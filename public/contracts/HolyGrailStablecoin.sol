// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title HolyGrail USD (HGUSD)
 * @notice Reference design for an institutional payment stablecoin (Circle FiatToken-style roles).
 * @dev NOT AUDITED. NOT DEPLOYED. Designed with reference to GENIUS Act, MiCA EMT and Basel BCBS
 *      requirements; compliance is a property of the issuer and its reserves, not of this code.
 *      Revision 2026-11-10 (v1 archived at contracts/archive/HolyGrailStablecoin.v1-2026-09-17.sol):
 *      - v1 did not compile (invalid hex literal in DTI_IDENTIFIER).
 *      - v1 declared owner/pendingOwner but had no way to transfer ownership or replace any role, so
 *        a compromised blacklister, pauser, master minter or rescuer key could never be revoked.
 *        Added two-step ownership and owner-only role setters; implemented the rescuer role.
 *      Revision 2026-11-10b (after failure-path review): implementation locked at construction (initialise
 *      only through the proxy constructor); separation of duties: the master minter cannot be the owner,
 *      and neither can be a minter, so no single key can grant itself a quota. Revision 2026-11-10c:
 *      replacing the master minter takes a 48-hour timelock, and a minter cannot become owner or master minter.
 *      Properties exercised in test-sol/RolesAndQuotas.t.sol.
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

    /// Locks the implementation so only a proxy, initialised atomically, can be used.
    function _disableInitializers() internal {
        _initialized = type(uint8).max;
    }
}

library Address {
    function isContract(address account) internal view returns (bool) {
        return account.code.length > 0;
    }
}

contract HolyGrailUSD is Initializable {
    string public name;
    string public symbol;
    uint8 public decimals;
    uint256 public totalSupply;

    mapping(address => uint256) private _balances;
    mapping(address => mapping(address => uint256)) private _allowances;

    // Privileged Roles
    address public owner;
    address public pendingOwner;
    address public masterMinter;
    address public blacklister;
    address public pauser;
    address public rescuer;

    mapping(address => bool) public minters;
    mapping(address => uint256) public minterAllowed;

    // Master-minter replacement timelock (an owner-key compromise cannot mint before 48h of public notice)
    uint256 public constant ROLE_TIMELOCK = 48 hours;
    address public pendingMasterMinter;
    uint256 public masterMinterChangeAt;
    event MasterMinterProposed(address indexed proposed, uint256 executableAt);

    bool public paused;
    mapping(address => bool) public isBlacklisted;

    // EIP-2612 Permit
    bytes32 public DOMAIN_SEPARATOR;
    mapping(address => uint256) public nonces;
    bytes32 public constant PERMIT_TYPEHASH = 0x6e71edae12b1b97f4d1f60370fef10105fa2faae0126114a169c64845d6126c9;

    // ISO 24165 Digital Token Identifier. HGUSD is a reference design and has NO registered DTI;
    // replace with the DTI Foundation-assigned identifier before any production use.
    bytes32 public constant DTI_IDENTIFIER = bytes32("NOT-REGISTERED");

    // Events
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event MasterMinterChanged(address indexed newMasterMinter);
    event MinterConfigured(address indexed minter, uint256 minterAllowedAmount);
    event MinterRemoved(address indexed minter);
    event Mint(address indexed minter, address indexed to, uint256 amount);
    event Burn(address indexed burner, uint256 amount);
    event Pause();
    event Unpause();
    event Blacklisted(address indexed _account);
    event UnBlacklisted(address indexed _account);
    event BlacklistedAccountWiped(address indexed _account, uint256 _wipedBalance);
    event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event BlacklisterChanged(address indexed newBlacklister);
    event PauserChanged(address indexed newPauser);
    event RescuerChanged(address indexed newRescuer);

    modifier onlyOwner() {
        require(msg.sender == owner, "Ownable: caller is not the owner");
        _;
    }

    modifier onlyMasterMinter() {
        require(msg.sender == masterMinter, "Caller is not master minter");
        _;
    }

    modifier whenNotPaused() {
        require(!paused, "Pausable: token transfers are paused");
        _;
    }

    modifier notBlacklisted(address account) {
        require(!isBlacklisted[account], "Compliance: address is blacklisted");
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
        address _blacklister,
        address _pauser,
        address _rescuer
    ) external initializer {
        require(_owner != address(0), "Zero address");
        require(_masterMinter != _owner, "Master minter must differ from owner");
        name = _name;
        symbol = _symbol;
        decimals = _decimals;

        owner = _owner;
        masterMinter = _masterMinter;
        blacklister = _blacklister;
        pauser = _pauser;
        rescuer = _rescuer;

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

    function balanceOf(address account) external view returns (uint256) {
        return _balances[account];
    }

    function allowance(address _owner, address _spender) external view returns (uint256) {
        return _allowances[_owner][_spender];
    }

    function transfer(address to, uint256 amount)
        external
        whenNotPaused
        notBlacklisted(msg.sender)
        notBlacklisted(to)
        returns (bool)
    {
        _transfer(msg.sender, to, amount);
        return true;
    }

    function approve(address spender, uint256 amount)
        external
        whenNotPaused
        notBlacklisted(msg.sender)
        notBlacklisted(spender)
        returns (bool)
    {
        _approve(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount)
        external
        whenNotPaused
        notBlacklisted(msg.sender)
        notBlacklisted(from)
        notBlacklisted(to)
        returns (bool)
    {
        uint256 currentAllowance = _allowances[from][msg.sender];
        require(currentAllowance >= amount, "ERC20: transfer amount exceeds allowance");
        unchecked {
            _approve(from, msg.sender, currentAllowance - amount);
        }
        _transfer(from, to, amount);
        return true;
    }

    function _transfer(address from, address to, uint256 amount) internal {
        require(from != address(0), "ERC20: transfer from zero address");
        require(to != address(0), "ERC20: transfer to zero address");

        uint256 fromBalance = _balances[from];
        require(fromBalance >= amount, "ERC20: transfer amount exceeds balance");
        unchecked {
            _balances[from] = fromBalance - amount;
            _balances[to] += amount;
        }

        emit Transfer(from, to, amount);
    }

    function _approve(address _owner, address _spender, uint256 amount) internal {
        require(_owner != address(0), "ERC20: approve from zero address");
        require(_spender != address(0), "ERC20: approve to zero address");
        _allowances[_owner][_spender] = amount;
        emit Approval(_owner, _spender, amount);
    }

    function configureMinter(address minter, uint256 minterAllowedAmount) external onlyMasterMinter returns (bool) {
        require(minter != address(0), "Zero address");
        require(minter != masterMinter && minter != owner, "Minter must be a separate key");
        minters[minter] = true;
        minterAllowed[minter] = minterAllowedAmount;
        emit MinterConfigured(minter, minterAllowedAmount);
        return true;
    }

    function removeMinter(address minter) external onlyMasterMinter returns (bool) {
        minters[minter] = false;
        minterAllowed[minter] = 0;
        emit MinterRemoved(minter);
        return true;
    }

    function mint(address to, uint256 amount)
        external
        whenNotPaused
        notBlacklisted(to)
        returns (bool)
    {
        require(minters[msg.sender], "Caller is not an authorized minter");
        require(amount <= minterAllowed[msg.sender], "Amount exceeds minter quota");

        minterAllowed[msg.sender] -= amount;
        totalSupply += amount;
        _balances[to] += amount;

        emit Mint(msg.sender, to, amount);
        emit Transfer(address(0), to, amount);
        return true;
    }

    function burn(uint256 amount) external whenNotPaused {
        uint256 balance = _balances[msg.sender];
        require(balance >= amount, "ERC20: burn amount exceeds balance");

        _balances[msg.sender] = balance - amount;
        totalSupply -= amount;

        emit Burn(msg.sender, amount);
        emit Transfer(msg.sender, address(0), amount);
    }

    function permit(
        address _owner,
        address spender,
        uint256 value,
        uint256 deadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external whenNotPaused notBlacklisted(_owner) notBlacklisted(spender) {
        require(block.timestamp <= deadline, "ERC20Permit: expired deadline");

        bytes32 structHash = keccak256(
            abi.encode(PERMIT_TYPEHASH, _owner, spender, value, nonces[_owner]++, deadline)
        );
        bytes32 hash = keccak256(abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR, structHash));
        address signer = ecrecover(hash, v, r, s);
        require(signer != address(0) && signer == _owner, "ERC20Permit: invalid signature");

        _approve(_owner, spender, value);
    }

    function blacklist(address account) external {
        require(msg.sender == blacklister, "Caller is not blacklister");
        isBlacklisted[account] = true;
        emit Blacklisted(account);
    }

    function unBlacklist(address account) external {
        require(msg.sender == blacklister, "Caller is not blacklister");
        isBlacklisted[account] = false;
        emit UnBlacklisted(account);
    }

    function wipeBlacklistedAccount(address account) external {
        require(msg.sender == blacklister, "Caller is not blacklister");
        require(isBlacklisted[account], "Account is not blacklisted");

        uint256 dirtyFunds = _balances[account];
        _balances[account] = 0;
        totalSupply -= dirtyFunds;

        emit BlacklistedAccountWiped(account, dirtyFunds);
        emit Transfer(account, address(0), dirtyFunds);
    }

    function pause() external {
        require(msg.sender == pauser, "Caller is not pauser");
        paused = true;
        emit Pause();
    }

    function unpause() external {
        require(msg.sender == pauser, "Caller is not pauser");
        paused = false;
        emit Unpause();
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
        require(!minters[pendingOwner], "Owner cannot be a minter");
        emit OwnershipTransferred(owner, pendingOwner);
        owner = pendingOwner;
        pendingOwner = address(0);
        // A proposal made by the previous owner does not survive the handover.
        pendingMasterMinter = address(0);
        masterMinterChangeAt = 0;
    }

    /// Step 1: propose a new master minter. Executable after ROLE_TIMELOCK; a new proposal restarts it.
    function proposeMasterMinter(address newMasterMinter) external onlyOwner {
        require(newMasterMinter != address(0), "Zero address");
        require(newMasterMinter != owner, "Master minter must differ from owner");
        require(!minters[newMasterMinter], "Master minter cannot be a minter");
        pendingMasterMinter = newMasterMinter;
        masterMinterChangeAt = block.timestamp + ROLE_TIMELOCK;
        emit MasterMinterProposed(newMasterMinter, masterMinterChangeAt);
    }

    /// Step 2: after the timelock, the owner completes the change.
    function executeMasterMinterChange() external onlyOwner {
        address newMasterMinter = pendingMasterMinter;
        require(newMasterMinter != address(0), "No pending master minter");
        require(block.timestamp >= masterMinterChangeAt, "Master minter timelock not expired");
        require(newMasterMinter != owner, "Master minter must differ from owner");
        require(!minters[newMasterMinter], "Master minter cannot be a minter");
        masterMinter = newMasterMinter;
        pendingMasterMinter = address(0);
        masterMinterChangeAt = 0;
        emit MasterMinterChanged(newMasterMinter);
    }

    function setBlacklister(address newBlacklister) external onlyOwner {
        require(newBlacklister != address(0), "Zero address");
        blacklister = newBlacklister;
        emit BlacklisterChanged(newBlacklister);
    }

    function setPauser(address newPauser) external onlyOwner {
        require(newPauser != address(0), "Zero address");
        pauser = newPauser;
        emit PauserChanged(newPauser);
    }

    function setRescuer(address newRescuer) external onlyOwner {
        require(newRescuer != address(0), "Zero address");
        rescuer = newRescuer;
        emit RescuerChanged(newRescuer);
    }

    /// @notice Recovers other ERC-20 tokens sent to this contract by mistake.
    function rescueERC20(address tokenContract, address to, uint256 amount) external {
        require(msg.sender == rescuer, "Caller is not rescuer");
        require(tokenContract != address(this), "Cannot rescue native stablecoin");
        (bool success, bytes memory data) = tokenContract.call(abi.encodeWithSignature("transfer(address,uint256)", to, amount));
        require(success && (data.length == 0 || abi.decode(data, (bool))), "Rescue transfer failed");
    }
}
