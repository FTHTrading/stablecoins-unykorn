// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title Quantum Shielded Dollar (Q-USD)
 * @notice Reference design: payment stablecoin with an optional post-quantum hash-commitment layer.
 * @dev NOT AUDITED. NOT DEPLOYED. Reference source for design review only.
 *      Revision 2026-11-10 (v1 archived at contracts/archive/QuantumShieldedDollar.v1-2026-09-17.sol):
 *      - Accounts with a registered commitment can only move funds via transferWithQuantumProof;
 *        transfer, transferFrom and approve revert for them (v1 let an attacker with a broken ECDSA
 *        key bypass the commitment through plain transfer()).
 *      - A registered commitment can only be rotated by revealing its pre-image (v1 allowed overwrite).
 *      - Emergency ownership recovery is commit-reveal, bound to the caller, with a block delay
 *        (v1's one-step reveal could be copied from the mempool by anyone).
 *      - Owner no longer mints outside a quota; minters can be removed; all roles are rotatable;
 *        ownership transfers in two steps.
 *      Security properties are exercised in test-sol/QuantumShieldedDollar.t.sol.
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

    // --- Post-Quantum (PQC) Security State ---
    // Quantum Pre-Image Root Commitment (Lamport / Winternitz / NIST ML-DSA Root Hash)
    bytes32 public quantumRootCommitment;
    mapping(address => bytes32) public accountQuantumCommitments;

    // Emergency override: commit-reveal bound to the caller, executable after a block delay.
    uint256 public constant OVERRIDE_DELAY_BLOCKS = 20;
    mapping(bytes32 => uint256) public overrideCommitBlock;

    // Reentrancy lock (Slither reentrancy-no-eth compliance)
    uint256 private _status;
    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;

    // Sanctions & Custodial Controls
    mapping(address => bool) public isBlacklisted;
    mapping(address => uint256) public minterQuotas;
    mapping(address => bool) public isAuthorizedMinter;

    // EIP-2612 Permit
    bytes32 public DOMAIN_SEPARATOR;
    mapping(address => uint256) public nonces;
    bytes32 public constant PERMIT_TYPEHASH = 0x6e71edae12b1b97f4d1f60370fef10105fa2faae0126114a169c64845d6126c9;

    // ISO Financial Codes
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
    event QuantumEmergencyOverrideCommitted(bytes32 indexed commitHash, address indexed committer, uint256 blockNumber);
    event QuantumEmergencyOverrideExecuted(address indexed oldOwner, address indexed newOwner);
    event MinterConfigured(address indexed minter, uint256 quota);
    event MinterRemoved(address indexed minter);
    event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event RoleUpdated(string role, address indexed previousHolder, address indexed newHolder);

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

    /// An account that registered a post-quantum commitment can only move funds with a pre-image proof.
    modifier notQuantumProtected(address account) {
        require(accountQuantumCommitments[account] == bytes32(0), "PQC: account requires transferWithQuantumProof");
        _;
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

    // --- Post-Quantum Hybrid Transfer Hook ---
    /**
     * @notice Executes a transfer requiring a valid Post-Quantum hash pre-image verification
     * @dev Protects against Shor's algorithm cracking classical ECDSA keys.
     */
    function transferWithQuantumProof(
        address to,
        uint256 amount,
        bytes32 pqPreimage,
        bytes32 nextCommitment
    ) external nonReentrant whenNotPaused notBlacklisted(msg.sender) notBlacklisted(to) returns (bool) {
        bytes32 registered = accountQuantumCommitments[msg.sender];
        if (registered != bytes32(0)) {
            // Verify Lamport/Hash preimage: keccak256(preimage) must equal registered commitment
            require(keccak256(abi.encodePacked(pqPreimage)) == registered, "PQC: Invalid quantum signature pre-image");
            // Rotate to next one-time hash commitment (Lamport/Winternitz one-time signature principle)
            accountQuantumCommitments[msg.sender] = nextCommitment;
        }

        _transfer(msg.sender, to, amount);
        return true;
    }

    /**
     * @notice Registers the first post-quantum hash commitment for an account. Once set, the account
     *         can only move funds via transferWithQuantumProof, and the commitment can only be changed
     *         by revealing its pre-image (rotateQuantumCommitment).
     */
    function registerQuantumCommitment(bytes32 pqCommitment) external {
        require(accountQuantumCommitments[msg.sender] == bytes32(0), "PQC: commitment already registered; rotate with pre-image");
        require(pqCommitment != bytes32(0), "PQC: empty commitment");
        accountQuantumCommitments[msg.sender] = pqCommitment;
        emit QuantumCommitmentRegistered(msg.sender, pqCommitment);
    }

    /// @notice Rotates a registered commitment by revealing its current pre-image.
    function rotateQuantumCommitment(bytes32 pqPreimage, bytes32 nextCommitment) external {
        bytes32 registered = accountQuantumCommitments[msg.sender];
        require(registered != bytes32(0), "PQC: no commitment registered");
        require(keccak256(abi.encodePacked(pqPreimage)) == registered, "PQC: Invalid quantum signature pre-image");
        require(nextCommitment != bytes32(0), "PQC: empty commitment");
        accountQuantumCommitments[msg.sender] = nextCommitment;
        emit QuantumCommitmentRegistered(msg.sender, nextCommitment);
    }

    /**
     * @notice Step 1 of emergency recovery. Publish keccak256(abi.encode(rootPreimage, newOwner,
     *         newRootCommitment, msg.sender)). Reveals nothing about the pre-image.
     */
    function commitEmergencyOverride(bytes32 commitHash) external {
        require(commitHash != bytes32(0), "PQC: empty commitment");
        require(overrideCommitBlock[commitHash] == 0, "PQC: commitment exists");
        overrideCommitBlock[commitHash] = block.number;
        emit QuantumEmergencyOverrideCommitted(commitHash, msg.sender, block.number);
    }

    /**
     * @notice Step 2: reveal at least OVERRIDE_DELAY_BLOCKS after the commit. The commitment is bound
     *         to the caller, so copying the reveal from the mempool does not help an attacker, and an
     *         attacker who commits after seeing the pre-image must wait out the delay, by which time
     *         the legitimate reveal has rotated the root commitment.
     */
    function executeEmergencyOverride(bytes32 rootPreimage, address newOwner, bytes32 newRootCommitment) external nonReentrant {
        bytes32 commitHash = keccak256(abi.encode(rootPreimage, newOwner, newRootCommitment, msg.sender));
        uint256 committedAt = overrideCommitBlock[commitHash];
        require(committedAt != 0, "PQC: no matching override commitment");
        require(block.number >= committedAt + OVERRIDE_DELAY_BLOCKS, "PQC: override commitment too recent");
        require(keccak256(abi.encodePacked(rootPreimage)) == quantumRootCommitment, "PQC: Root pre-image mismatch");
        require(newOwner != address(0), "Invalid new owner");
        delete overrideCommitBlock[commitHash];

        address previousOwner = owner;
        owner = newOwner;
        pendingOwner = address(0);
        quantumRootCommitment = newRootCommitment;

        emit QuantumEmergencyOverrideExecuted(previousOwner, newOwner);
    }

    // --- Mint / Burn / Freeze Controls ---
    function configureMinter(address minter, uint256 quota) external {
        require(msg.sender == masterMinter || msg.sender == owner, "Unauthorized");
        require(minter != address(0), "Zero address");
        isAuthorizedMinter[minter] = true;
        minterQuotas[minter] = quota;
        emit MinterConfigured(minter, quota);
    }

    function removeMinter(address minter) external {
        require(msg.sender == masterMinter || msg.sender == owner, "Unauthorized");
        isAuthorizedMinter[minter] = false;
        minterQuotas[minter] = 0;
        emit MinterRemoved(minter);
    }

    /// Every mint, including one by the owner, must come from a configured minter within its quota.
    function mint(address to, uint256 amount) external whenNotPaused notBlacklisted(to) returns (bool) {
        require(isAuthorizedMinter[msg.sender], "Not authorized minter");
        require(minterQuotas[msg.sender] >= amount, "Quota exceeded");
        minterQuotas[msg.sender] -= amount;

        totalSupply += amount;
        _balances[to] += amount;

        emit Mint(msg.sender, to, amount);
        emit Transfer(address(0), to, amount);
        return true;
    }

    function burn(uint256 amount) external whenNotPaused {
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
    }

    // --- Ownership (two-step) and role rotation ---
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Zero address");
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }

    function acceptOwnership() external {
        require(msg.sender == pendingOwner, "Caller is not pending owner");
        emit OwnershipTransferred(owner, pendingOwner);
        owner = pendingOwner;
        pendingOwner = address(0);
    }

    function setMasterMinter(address a) external onlyOwner {
        require(a != address(0), "Zero address");
        emit RoleUpdated("masterMinter", masterMinter, a);
        masterMinter = a;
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
