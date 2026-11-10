// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title Quantum Shielded Dollar (Q-USD)
 * @notice Reference design: payment stablecoin with an optional post-quantum hash-commitment layer.
 * @dev NOT AUDITED. NOT DEPLOYED. Reference source for design review only.
 *
 *      Threat model of the PQ layer: an attacker who can forge the account's ECDSA signatures.
 *      Revision 2026-11-10c (v1 archived at contracts/archive/QuantumShieldedDollar.v1-2026-09-17.sol),
 *      after two failure-path review rounds:
 *      - A protected account (one that registered a commitment) cannot transfer, approve, burn or be
 *        drawn on via transferFrom. Its funds move only through commit-reveal, which needs BOTH factors:
 *          1. the account itself (ECDSA) sends commitQuantumTransfer(keccak256(abi.encode(from, to, amount, preimage, next)));
 *          2. after QUANTUM_REVEAL_DELAY_BLOCKS, anyone submits executeQuantumTransfer(from, to, amount, preimage, next).
 *        Commitments are keyed by (hash, committer), so a commitment by anyone other than `from` is useless.
 *      - Once a reveal matches an aged commitment by `from` and the registered pre-image, it ALWAYS
 *        consumes the pre-image (rotates the commitment) and never reverts; if the transfer itself can't
 *        happen (paused, blacklisted party, zero recipient, insufficient balance) it is recorded as
 *        skipped. A zero next commitment locks the account's PQ path instead of removing protection.
 *        Residual: a reveal that fails the commitment checks (none / too recent) still exposes the
 *        pre-image in calldata; clients must only broadcast a reveal for an aged commitment.
 *      - Emergency ownership recovery is commit-reveal bound to the caller, with a block delay. On
 *        recovery every role is reset, every minter authorisation is invalidated and the token is paused.
 *      - Separation of duties: only the master minter configures minters; owner, master minter and
 *        minters are distinct keys. Replacing the master minter takes a 48-hour public timelock
 *        (proposeMasterMinter / executeMasterMinterChange), so an owner-key compromise cannot mint
 *        before it is visible on-chain for 48 hours.
 *      - The implementation is locked at construction; initialise only through the proxy constructor.
 *      Properties are exercised in test-sol/QuantumShieldedDollar.t.sol.
 */

abstract contract Initializable {
    uint8 private _initialized;
    bool private _initializing;

    event Initialized(uint8 version);

    modifier initializer() {
        bool isTopLevelCall = !_initializing;
        require(
            (isTopLevelCall && _initialized < 1) || (!Address.isContract(address(this)) && _initialized == 1),
            "Initializable: contract is already initialized"
        );
        _initialized = 1;
        if (isTopLevelCall) {
            _initializing = true;
        }
        _;
        if (isTopLevelCall) {
            _initializing = false;
            emit Initialized(1);
        }
    }

    /// Locks the implementation contract so only a proxy (initialised atomically) can be used.
    function _disableInitializers() internal {
        _initialized = type(uint8).max;
    }
}

library Address {
    function isContract(address account) internal view returns (bool) {
        return account.code.length > 0;
    }
}

contract QuantumShieldedDollar is Initializable {
    // --- ERC-20 Parameters ---
    string public name;
    string public symbol;
    uint8 public decimals;
    uint256 public totalSupply;

    mapping(address => uint256) private _balances;
    mapping(address => mapping(address => uint256)) private _allowances;

    // --- Governance & Roles ---
    address public owner;
    address public pendingOwner;
    address public masterMinter;
    address public complianceOfficer;
    address public pauser;
    bool public paused;

    // --- Post-Quantum (PQ) Security State ---
    bytes32 public quantumRootCommitment;
    mapping(address => bytes32) public accountQuantumCommitments;

    uint256 public constant QUANTUM_REVEAL_DELAY_BLOCKS = 20;
    mapping(bytes32 => uint256) public quantumTransferCommitBlock;

    uint256 public constant OVERRIDE_DELAY_BLOCKS = 20;
    mapping(bytes32 => uint256) public overrideCommitBlock;

    // Reentrancy lock
    uint256 private _status;
    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;

    // Sanctions & minting
    mapping(address => bool) public isBlacklisted;
    mapping(address => uint256) public minterQuotas;
    mapping(address => bool) public isAuthorizedMinter;
    uint256 public minterEpoch;
    mapping(address => uint256) public minterEpochOf;

    // Master-minter replacement timelock
    uint256 public constant ROLE_TIMELOCK = 48 hours;
    address public pendingMasterMinter;
    uint256 public masterMinterChangeAt;

    // Sentinel commitment with no known pre-image: the account's PQ path is locked.
    bytes32 public constant QUANTUM_LOCKED = keccak256("QSD-PQ-LOCKED");

    // EIP-712 domain (permit not implemented in this reference design)
    bytes32 public DOMAIN_SEPARATOR;
    mapping(address => uint256) public nonces;

    // Illustrative identifier only (not a registered ISO 24165 DTI)
    bytes32 public constant ISO24165_DTI = 0x512D5553442D5155414E54554D2D445449000000000000000000000000000000;
    string public constant JURISDICTION_FILING = "WY-2026-002019968";

    // --- Events ---
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event Mint(address indexed minter, address indexed to, uint256 amount);
    event Burn(address indexed burner, uint256 amount);
    event BlacklistUpdated(address indexed target, bool status);
    event AssetSeized(address indexed target, uint256 amount);
    event QuantumCommitmentRegistered(address indexed account, bytes32 pqCommitment);
    event QuantumTransferCommitted(bytes32 indexed commitHash, address indexed committer, uint256 blockNumber);
    event QuantumTransferExecuted(address indexed from, address indexed to, uint256 amount, bytes32 nextCommitment);
    event QuantumTransferSkipped(address indexed from, address indexed to, uint256 amount, string reason);
    event MasterMinterProposed(address indexed proposed, uint256 executableAt);
    event QuantumEmergencyOverrideCommitted(bytes32 indexed commitHash, address indexed committer, uint256 blockNumber);
    event QuantumEmergencyOverrideExecuted(address indexed oldOwner, address indexed newOwner);
    event MinterConfigured(address indexed minter, uint256 quota);
    event MinterRemoved(address indexed minter);
    event MintersInvalidated(uint256 newEpoch);
    event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event RoleUpdated(string role, address indexed previousHolder, address indexed newHolder);
    event PausedSet(bool paused);

    modifier nonReentrant() {
        require(_status != _ENTERED, "ReentrancyGuard: reentrant call");
        _status = _ENTERED;
        _;
        _status = _NOT_ENTERED;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Unauthorized: not owner");
        _;
    }

    modifier onlyCompliance() {
        require(msg.sender == complianceOfficer || msg.sender == owner, "Unauthorized: compliance");
        _;
    }

    modifier whenNotPaused() {
        require(!paused, "Pausable: paused");
        _;
    }

    modifier notBlacklisted(address account) {
        require(!isBlacklisted[account], "Compliance: blacklisted");
        _;
    }

    /// A protected account's funds move only through commit-reveal (executeQuantumTransfer).
    modifier notQuantumProtected(address account) {
        require(accountQuantumCommitments[account] == bytes32(0), "PQC: account requires commit-reveal transfer");
        _;
    }

    constructor() {
        _disableInitializers();
    }

    function initialize(
        string memory _name,
        string memory _symbol,
        uint8 _decimals,
        address _owner,
        address _masterMinter,
        address _complianceOfficer,
        address _pauser,
        bytes32 _initialQuantumCommitment
    ) external initializer {
        require(_owner != address(0), "Zero address");
        require(_masterMinter != _owner, "Master minter must differ from owner");
        name = _name;
        symbol = _symbol;
        decimals = _decimals;

        owner = _owner;
        masterMinter = _masterMinter;
        complianceOfficer = _complianceOfficer;
        pauser = _pauser;
        quantumRootCommitment = _initialQuantumCommitment;
        _status = _NOT_ENTERED;

        DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256(bytes(_name)),
                keccak256(bytes("1")),
                block.chainid,
                address(this)
            )
        );
    }

    // --- Standard Views ---
    function balanceOf(address account) external view returns (uint256) {
        return _balances[account];
    }

    function allowance(address _owner, address _spender) external view returns (uint256) {
        return _allowances[_owner][_spender];
    }

    function isMinter(address account) public view returns (bool) {
        return isAuthorizedMinter[account] && minterEpochOf[account] == minterEpoch;
    }

    // --- Transfers ---
    function transfer(address to, uint256 amount)
        external
        nonReentrant
        whenNotPaused
        notBlacklisted(msg.sender)
        notBlacklisted(to)
        notQuantumProtected(msg.sender)
        returns (bool)
    {
        _transfer(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount)
        external
        nonReentrant
        whenNotPaused
        notBlacklisted(msg.sender)
        notBlacklisted(from)
        notBlacklisted(to)
        notQuantumProtected(from)
        returns (bool)
    {
        uint256 currentAllowance = _allowances[from][msg.sender];
        require(currentAllowance >= amount, "Allowance exceeded");
        unchecked {
            _approve(from, msg.sender, currentAllowance - amount);
        }
        _transfer(from, to, amount);
        return true;
    }

    function approve(address spender, uint256 amount)
        external
        whenNotPaused
        notBlacklisted(msg.sender)
        notBlacklisted(spender)
        notQuantumProtected(msg.sender)
        returns (bool)
    {
        _approve(msg.sender, spender, amount);
        return true;
    }

    function _transfer(address from, address to, uint256 amount) internal {
        require(from != address(0), "From zero address");
        require(to != address(0), "To zero address");

        uint256 fromBal = _balances[from];
        require(fromBal >= amount, "Balance insufficient");
        unchecked {
            _balances[from] = fromBal - amount;
            _balances[to] += amount;
        }

        emit Transfer(from, to, amount);
    }

    function _approve(address _owner, address _spender, uint256 amount) internal {
        require(_owner != address(0), "Zero owner");
        require(_spender != address(0), "Zero spender");
        _allowances[_owner][_spender] = amount;
        emit Approval(_owner, _spender, amount);
    }

    // --- Post-Quantum commit-reveal transfers ---

    /// @notice Registers the first commitment for msg.sender. Afterwards it cannot be overwritten.
    function registerQuantumCommitment(bytes32 pqCommitment) external {
        require(accountQuantumCommitments[msg.sender] == bytes32(0), "PQC: commitment already registered; rotate with pre-image");
        require(pqCommitment != bytes32(0), "PQC: empty commitment");
        require(pqCommitment != QUANTUM_LOCKED, "PQC: reserved commitment value");
        accountQuantumCommitments[msg.sender] = pqCommitment;
        emit QuantumCommitmentRegistered(msg.sender, pqCommitment);
    }

    /// @notice Hash to commit for a protected-account transfer (or rotation, with amount 0).
    function quantumTransferHash(address from, address to, uint256 amount, bytes32 preimage, bytes32 nextCommitment)
        public
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(from, to, amount, preimage, nextCommitment));
    }

    /// @notice Step 1 (factor 1, ECDSA): the account itself publishes an opaque commitment.
    ///         Stored per committer, so copies by other addresses neither block nor count.
    function commitQuantumTransfer(bytes32 commitHash) external {
        require(commitHash != bytes32(0), "PQC: empty commitment");
        bytes32 slot = keccak256(abi.encode(commitHash, msg.sender));
        require(quantumTransferCommitBlock[slot] == 0, "PQC: commitment exists");
        quantumTransferCommitBlock[slot] = block.number;
        emit QuantumTransferCommitted(commitHash, msg.sender, block.number);
    }

    /**
     * @notice Step 2: reveal at least QUANTUM_REVEAL_DELAY_BLOCKS after the commit. Anyone may submit.
     *         amount == 0 rotates the commitment without moving funds (to may then be zero).
     */
    function executeQuantumTransfer(address from, address to, uint256 amount, bytes32 preimage, bytes32 nextCommitment)
        external
        nonReentrant
    {
        bytes32 registered = accountQuantumCommitments[from];
        require(registered != bytes32(0) && registered != QUANTUM_LOCKED, "PQC: no commitment registered");
        bytes32 slot = keccak256(abi.encode(quantumTransferHash(from, to, amount, preimage, nextCommitment), from));
        uint256 committedAt = quantumTransferCommitBlock[slot];
        require(committedAt != 0, "PQC: no matching transfer commitment");
        require(block.number >= committedAt + QUANTUM_REVEAL_DELAY_BLOCKS, "PQC: transfer commitment too recent");
        require(keccak256(abi.encodePacked(preimage)) == registered, "PQC: Invalid quantum signature pre-image");

        // Verified: from here on nothing reverts. The pre-image is now public, so it is always consumed.
        delete quantumTransferCommitBlock[slot];
        // A zero or unchanged next commitment would leave the now-public pre-image live: lock instead.
        bytes32 next = (nextCommitment == bytes32(0) || nextCommitment == registered) ? QUANTUM_LOCKED : nextCommitment;
        accountQuantumCommitments[from] = next;
        emit QuantumCommitmentRegistered(from, next);

        if (amount == 0) {
            emit QuantumTransferExecuted(from, to, 0, next);
            return;
        }
        string memory reason;
        if (paused) reason = "paused";
        else if (isBlacklisted[from]) reason = "sender blacklisted";
        else if (isBlacklisted[to]) reason = "recipient blacklisted";
        else if (to == address(0)) reason = "zero recipient";
        else if (_balances[from] < amount) reason = "insufficient balance";
        if (bytes(reason).length != 0) {
            emit QuantumTransferSkipped(from, to, amount, reason);
            return;
        }
        _transfer(from, to, amount);
        emit QuantumTransferExecuted(from, to, amount, next);
    }

    // --- Emergency ownership recovery (commit-reveal) ---

    /// Step 1: publish keccak256(abi.encode(rootPreimage, newOwner, newRootCommitment, msg.sender)).
    function commitEmergencyOverride(bytes32 commitHash) external {
        require(commitHash != bytes32(0), "PQC: empty commitment");
        require(overrideCommitBlock[commitHash] == 0, "PQC: commitment exists");
        overrideCommitBlock[commitHash] = block.number;
        emit QuantumEmergencyOverrideCommitted(commitHash, msg.sender, block.number);
    }

    /// Step 2: reveal after OVERRIDE_DELAY_BLOCKS. Resets roles, invalidates minters and pauses.
    function executeEmergencyOverride(bytes32 rootPreimage, address newOwner, bytes32 newRootCommitment) external nonReentrant {
        bytes32 commitHash = keccak256(abi.encode(rootPreimage, newOwner, newRootCommitment, msg.sender));
        uint256 committedAt = overrideCommitBlock[commitHash];
        require(committedAt != 0, "PQC: no matching override commitment");
        require(block.number >= committedAt + OVERRIDE_DELAY_BLOCKS, "PQC: override commitment too recent");
        require(keccak256(abi.encodePacked(rootPreimage)) == quantumRootCommitment, "PQC: Root pre-image mismatch");
        require(newOwner != address(0), "Invalid new owner");
        require(newRootCommitment != bytes32(0), "PQC: empty commitment");
        delete overrideCommitBlock[commitHash];

        address previousOwner = owner;
        owner = newOwner;
        pendingOwner = address(0);
        quantumRootCommitment = newRootCommitment;

        emit RoleUpdated("masterMinter", masterMinter, address(0));
        masterMinter = address(0);
        pendingMasterMinter = address(0);
        masterMinterChangeAt = 0;
        emit RoleUpdated("complianceOfficer", complianceOfficer, newOwner);
        complianceOfficer = newOwner;
        emit RoleUpdated("pauser", pauser, newOwner);
        pauser = newOwner;
        minterEpoch += 1;
        emit MintersInvalidated(minterEpoch);
        paused = true;
        emit PausedSet(true);

        emit QuantumEmergencyOverrideExecuted(previousOwner, newOwner);
    }

    // --- Mint / Burn / Compliance ---

    /// Only the master minter configures minters, and never itself or the owner.
    function configureMinter(address minter, uint256 quota) external {
        require(msg.sender == masterMinter && masterMinter != address(0), "Unauthorized: not master minter");
        require(minter != address(0), "Zero address");
        require(minter != masterMinter && minter != owner, "Minter must be a separate key");
        isAuthorizedMinter[minter] = true;
        minterEpochOf[minter] = minterEpoch;
        minterQuotas[minter] = quota;
        emit MinterConfigured(minter, quota);
    }

    function removeMinter(address minter) external {
        require(msg.sender == masterMinter || msg.sender == owner, "Unauthorized");
        isAuthorizedMinter[minter] = false;
        minterQuotas[minter] = 0;
        emit MinterRemoved(minter);
    }

    function mint(address to, uint256 amount) external whenNotPaused notBlacklisted(to) returns (bool) {
        require(isMinter(msg.sender), "Not authorized minter");
        require(minterQuotas[msg.sender] >= amount, "Quota exceeded");
        minterQuotas[msg.sender] -= amount;

        totalSupply += amount;
        _balances[to] += amount;

        emit Mint(msg.sender, to, amount);
        emit Transfer(address(0), to, amount);
        return true;
    }

    function burn(uint256 amount) external whenNotPaused notQuantumProtected(msg.sender) {
        uint256 bal = _balances[msg.sender];
        require(bal >= amount, "Burn exceeds balance");

        _balances[msg.sender] = bal - amount;
        totalSupply -= amount;

        emit Burn(msg.sender, amount);
        emit Transfer(msg.sender, address(0), amount);
    }

    function setBlacklist(address target, bool status) external onlyCompliance {
        isBlacklisted[target] = status;
        emit BlacklistUpdated(target, status);
    }

    function seizeBlacklistedFunds(address target) external onlyCompliance nonReentrant {
        require(isBlacklisted[target], "Target not blacklisted");
        uint256 dirtyBalance = _balances[target];
        require(dirtyBalance > 0, "No balance to seize");

        _balances[target] = 0;
        totalSupply -= dirtyBalance;

        emit AssetSeized(target, dirtyBalance);
        emit Transfer(target, address(0), dirtyBalance);
    }

    function setPaused(bool _paused) external {
        require(msg.sender == pauser || msg.sender == owner, "Unauthorized");
        paused = _paused;
        emit PausedSet(_paused);
    }

    // --- Ownership (two-step) and role rotation ---
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Zero address");
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }

    function acceptOwnership() external {
        require(msg.sender == pendingOwner, "Caller is not pending owner");
        require(pendingOwner != masterMinter, "Owner must differ from master minter");
        require(!isMinter(pendingOwner), "Owner cannot be a minter");
        emit OwnershipTransferred(owner, pendingOwner);
        owner = pendingOwner;
        pendingOwner = address(0);
        // A proposal made by the previous owner does not survive the handover.
        pendingMasterMinter = address(0);
        masterMinterChangeAt = 0;
    }

    /// Step 1: propose a new master minter. Executable after ROLE_TIMELOCK; a new proposal restarts it.
    function proposeMasterMinter(address a) external onlyOwner {
        require(a != address(0), "Zero address");
        require(a != owner, "Master minter must differ from owner");
        require(!isMinter(a), "Master minter cannot be a minter");
        pendingMasterMinter = a;
        masterMinterChangeAt = block.timestamp + ROLE_TIMELOCK;
        emit MasterMinterProposed(a, masterMinterChangeAt);
    }

    /// Step 2: after the timelock, the owner completes the change.
    function executeMasterMinterChange() external onlyOwner {
        address a = pendingMasterMinter;
        require(a != address(0), "No pending master minter");
        require(block.timestamp >= masterMinterChangeAt, "Master minter timelock not expired");
        require(a != owner, "Master minter must differ from owner");
        require(!isMinter(a), "Master minter cannot be a minter");
        emit RoleUpdated("masterMinter", masterMinter, a);
        masterMinter = a;
        pendingMasterMinter = address(0);
        masterMinterChangeAt = 0;
    }

    function setComplianceOfficer(address a) external onlyOwner {
        require(a != address(0), "Zero address");
        emit RoleUpdated("complianceOfficer", complianceOfficer, a);
        complianceOfficer = a;
    }

    function setPauser(address a) external onlyOwner {
        require(a != address(0), "Zero address");
        emit RoleUpdated("pauser", pauser, a);
        pauser = a;
    }
}
