/**
 * Contract Control Surfaces — what each token's live contract lets its operator do.
 *
 * Every address and every function name below was checked against live Ethereum mainnet
 * bytecode on 2026-11-10 (proxies followed through the EIP-1967 implementation slot).
 * Reproduce: `node scripts/check-token-selectors.mjs` and `node scripts/check-cited-functions.mjs`;
 * results are in docs/evidence/. Code blocks are function signatures from the verified
 * interface, with simplified comments; they are not verbatim source.
 */
const CONTRACTS_DATABASE = [
  {
    id: "usdt",
    name: "Tether USD",
    ticker: "USDT",
    address: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    chain: "Ethereum Mainnet",
    deployDate: "2017",
    category: "Custodial fiat-backed",
    locCount: "11,075 bytes (single contract)",
    proxyType: "Not a proxy; legacy forwarding via deprecate(upgradedAddress)",
    hiddenSecrets: [
      {
        title: "Transfer fee parameters (`setParams`)",
        severity: "HIGH",
        description: "The owner can set a per-transfer fee (basis points plus a maximum per transfer). The contract enforces upper bounds on both. Tether has kept the fee at zero; the function remains in the live bytecode.",
        codeSnippet: `// Present in live bytecode (checked 2026-11-10)
function setParams(uint newBasisPoints, uint newMaxFee) public onlyOwner;
// transfer() deducts min(value * basisPointsRate / 10000, maximumFee) and credits it to owner`
      },
      {
        title: "Non-standard ERC-20 return values",
        severity: "MEDIUM",
        description: "USDT's transfer() and approve() do not return a bool. Integrations that expect the standard IERC20 return value revert when calling USDT directly; use a safe-transfer wrapper (for example OpenZeppelin SafeERC20). This is an integration-compatibility issue, not a reentrancy issue.",
        codeSnippet: `// Standard ERC-20:  function transfer(address to, uint256 value) external returns (bool);
// USDT (live):       function transfer(address _to, uint _value) public;   // no return value`
      },
      {
        title: "Blacklist and balance destruction (`destroyBlackFunds`)",
        severity: "HIGH",
        description: "The owner can blacklist an address and then zero its balance, reducing total supply. A single owner key performs both steps; no on-chain multi-party approval is required by the contract.",
        codeSnippet: `// Present in live bytecode (checked 2026-11-10)
function addBlackList(address _evilUser) public onlyOwner;
function removeBlackList(address _clearedUser) public onlyOwner;
function destroyBlackFunds(address _blackListedUser) public onlyOwner; // requires isBlackListed`
      }
    ],
    roles: [
      { name: "Owner", power: "Sets fees, pauses, issues and redeems supply (issue/redeem), blacklists, destroys blacklisted balances, and can forward all calls to a new contract via deprecate()." }
    ]
  },
  {
    id: "usdc",
    name: "USD Coin",
    ticker: "USDC",
    address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    chain: "Ethereum Mainnet",
    deployDate: "2018 (FiatToken v2.x implementation)",
    category: "Regulated custodial fiat-backed",
    locCount: "Proxy 2,186 bytes · implementation 23,464 bytes",
    proxyType: "Upgradeable proxy (FiatTokenProxy, admin-controlled)",
    hiddenSecrets: [
      {
        title: "Proxy admin can replace the implementation",
        severity: "HIGH",
        description: "The proxy admin can point USDC at new implementation code in one transaction. This is how Circle ships upgrades; it also means the token's rules are only as fixed as the admin key's governance.",
        codeSnippet: `// FiatTokenProxy — present in live bytecode (checked 2026-11-10)
function upgradeTo(address newImplementation) external ifAdmin;
function upgradeToAndCall(address newImplementation, bytes calldata data) external payable ifAdmin;
function changeAdmin(address newAdmin) external ifAdmin;`
      },
      {
        title: "Blacklisting (no wipe function)",
        severity: "HIGH",
        description: "The blacklister role can block an address from sending or receiving USDC. The live implementation has no function that wipes a blacklisted balance; blocked funds stay in place until unblacklisted. (Compare PYUSD's wipeFrozenAddress and USDT's destroyBlackFunds.)",
        codeSnippet: `// Present in live implementation (checked 2026-11-10)
function blacklist(address _account) external onlyBlacklister;
function unBlacklist(address _account) external onlyBlacklister;
// Not present: wipeBlacklistedAccount(address)`
      },
      {
        title: "Signed-authorization transfers (EIP-3009) and permit (EIP-2612)",
        severity: "MEDIUM",
        description: "USDC accepts off-chain signed authorizations. A signature stays valid until its validBefore time or until used, so a phished signature can be submitted by anyone who holds it. This is also the primitive x402 facilitators use to settle payments.",
        codeSnippet: `// Present in live implementation (checked 2026-11-10)
function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s) external;
function receiveWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s) external;
function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external;`
      }
    ],
    roles: [
      { name: "Proxy admin", power: "Upgrades the implementation and changes the admin." },
      { name: "Master minter", power: "Adds and removes minters and sets each minter's allowance (configureMinter / removeMinter)." },
      { name: "Blacklister", power: "Blacklists and unblacklists addresses; cannot wipe balances." },
      { name: "Pauser", power: "Pauses all transfers." },
      { name: "Rescuer", power: "Recovers other ERC-20 tokens sent to the contract (rescueERC20)." }
    ]
  },
  {
    id: "pyusd",
    name: "PayPal USD",
    ticker: "PYUSD",
    address: "0x6c3ea9036406852006290770BEdFcAbA0e23A0e8",
    chain: "Ethereum Mainnet",
    deployDate: "2023",
    category: "Trust-company-issued fiat-backed (Paxos)",
    locCount: "Proxy 1,506 bytes · implementation 18,334 bytes",
    proxyType: "Upgradeable proxy (EIP-1967 implementation slot)",
    hiddenSecrets: [
      {
        title: "Freeze, then wipe (`wipeFrozenAddress`)",
        severity: "HIGH",
        description: "The asset-protection role can freeze an address and then wipe its balance, reducing supply. This is the Paxos token design; the function is wipeFrozenAddress (there is no wipeAccount).",
        codeSnippet: `// Present in live implementation (checked 2026-11-10)
function freeze(address _addr) public;            // asset-protection role
function unfreeze(address _addr) public;
function wipeFrozenAddress(address _addr) public; // requires the address to be frozen`
      },
      {
        title: "Supply controller mints and burns without on-chain collateral checks",
        severity: "MEDIUM",
        description: "Supply changes are made by the supply-controller role. The contract does not check reserves on-chain; backing is attested off-chain by the issuer.",
        codeSnippet: `// Present in live implementation (checked 2026-11-10)
function increaseSupply(uint256 _value) public returns (bool success); // supply controller
function decreaseSupply(uint256 _value) public returns (bool success);`
      }
    ],
    roles: [
      { name: "Asset protection", power: "Freezes, unfreezes and wipes frozen balances." },
      { name: "Supply controller", power: "Increases and decreases supply." },
      { name: "Owner / proxy admin", power: "Upgrades the implementation, pauses, and reassigns roles." }
    ]
  },
  {
    id: "usds",
    name: "Sky Dollar",
    ticker: "USDS",
    address: "0xdC035D45d973E3EC169d2276DDab16f1e407384F",
    chain: "Ethereum Mainnet",
    deployDate: "2024",
    category: "Crypto-collateralised (Sky protocol)",
    locCount: "Proxy 170 bytes · implementation 6,731 bytes",
    proxyType: "Upgradeable proxy (UUPS: upgradeToAndCall on the implementation)",
    hiddenSecrets: [
      {
        title: "Ward-based authority and upgradeability",
        severity: "HIGH",
        description: "Accounts granted 'ward' status (rely/deny) can mint and burn and can upgrade the token implementation. Who holds ward status is set by Sky governance.",
        codeSnippet: `// Present in live implementation (checked 2026-11-10)
function rely(address usr) external;   // auth: grant ward
function deny(address usr) external;   // auth: revoke ward
function mint(address to, uint256 value) external;   // auth
function burn(address from, uint256 value) external;
function upgradeToAndCall(address newImplementation, bytes memory data) external payable; // auth`
      },
      {
        title: "No freeze function in the deployed token",
        severity: "INFO",
        description: "A freeze capability for USDS was discussed publicly but is not in the deployed implementation: there is no freeze(address) in the live bytecode. Because the token is upgradeable, governance could add one later.",
        codeSnippet: `// Checked 2026-11-10: freeze(address) is NOT present in the live implementation.`
      }
    ],
    roles: [
      { name: "Wards", power: "Mint, burn, grant/revoke wards, and upgrade the implementation; assigned through Sky governance." }
    ]
  },
  {
    id: "usde",
    name: "Ethena USDe",
    ticker: "USDe",
    address: "0x4c9EDD5852cd905f086C759E8383e09bff1E68B3",
    chain: "Ethereum Mainnet",
    deployDate: "2023–2024",
    category: "Synthetic dollar (hedged spot + short perpetuals)",
    locCount: "7,567 bytes (single contract)",
    proxyType: "Not upgradeable (no proxy, no upgrade functions)",
    hiddenSecrets: [
      {
        title: "Single minter address set by the owner",
        severity: "HIGH",
        description: "The token contract itself is simple and not upgradeable. The owner sets one minter address (Ethena's minting contract); that contract decides who may mint and redeem. Ownership uses a two-step transfer.",
        codeSnippet: `// Present in live bytecode (checked 2026-11-10)
function setMinter(address newMinter) external;       // onlyOwner
function mint(address to, uint256 amount) external;   // only the minter
function transferOwnership(address newOwner) public;  // two-step: acceptOwnership()
// Not present: upgradeTo / upgradeToAndCall`
      },
      {
        title: "Backing depends on funding rates and off-exchange custody",
        severity: "HIGH",
        description: "USDe is backed by spot crypto hedged with short perpetual futures. Persistently negative funding erodes backing, and collateral held with off-exchange settlement providers adds counterparty exposure. This is a design risk described in Ethena's public documentation, not a contract function.",
        codeSnippet: `// Economic model (illustrative):
// backing ≈ spot_collateral + short_perp_PnL
// yield   ≈ staking_yield + funding_rate      (negative when funding < -staking_yield)`
      }
    ],
    roles: [
      { name: "Owner", power: "Sets the minter address; ownership transfers in two steps." },
      { name: "Minter (Ethena minting contract)", power: "Mints USDe against approved collateral orders." }
    ]
  },
  {
    id: "buidl",
    name: "BlackRock USD Institutional Digital Liquidity Fund",
    ticker: "BUIDL",
    address: "0x7712c34205737192402172409a8F7ccef8aA2AEc",
    chain: "Ethereum Mainnet",
    deployDate: "2024",
    category: "Tokenised money-market fund shares (issued via Securitize)",
    locCount: "703-byte proxy (implementation not at the EIP-1967 slot)",
    proxyType: "Proxy (non-EIP-1967 layout)",
    hiddenSecrets: [
      {
        title: "Transfers limited to approved investors",
        severity: "INFO",
        description: "BUIDL is a fund share, not a payment stablecoin. Per BlackRock and Securitize public materials, transfers are limited to whitelisted, qualified investors, and the token is administered by Securitize as transfer agent. We have not decompiled the implementation; treat the specifics as issuer-stated.",
        codeSnippet: `// Checked 2026-11-10: contract present at 0x7712c34205737192402172409a8F7ccef8aA2AEc (703-byte proxy).
// Transfer-restriction logic lives in the implementation and compliance services (not decompiled here).`
      }
    ],
    roles: [
      { name: "Transfer agent (Securitize)", power: "Maintains the investor whitelist and share register (issuer-stated)." }
    ]
  }
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CONTRACTS_DATABASE };
}
