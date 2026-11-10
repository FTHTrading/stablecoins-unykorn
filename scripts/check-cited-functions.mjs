// Verifies every function name the Lab's contract-analysis module cites exists in live
// Ethereum bytecode (following EIP-1967 proxies). Re-run: node scripts/check-cited-functions.mjs
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("./check-token-selectors.mjs", import.meta.url), "utf8");
const lib = src.slice(0, src.indexOf("const CHECKS"));
const mod = await import("data:text/javascript," + encodeURIComponent(lib + "\nexport { codeOf, has, sel };"));
const CITED = {
  USDT: ["0xdAC17F958D2ee523a2206206994597C13D831ec7", ["setParams(uint256,uint256)", "addBlackList(address)", "removeBlackList(address)", "destroyBlackFunds(address)", "deprecate(address)", "issue(uint256)", "redeem(uint256)", "pause()"]],
  USDC: ["0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", ["upgradeTo(address)", "upgradeToAndCall(address,bytes)", "changeAdmin(address)", "blacklist(address)", "unBlacklist(address)", "configureMinter(address,uint256)", "removeMinter(address)", "pause()", "rescueERC20(address,address,uint256)", "transferWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)", "receiveWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)", "permit(address,address,uint256,uint256,uint8,bytes32,bytes32)"]],
  PYUSD: ["0x6c3ea9036406852006290770BEdFcAbA0e23A0e8", ["freeze(address)", "unfreeze(address)", "wipeFrozenAddress(address)", "increaseSupply(uint256)", "decreaseSupply(uint256)", "pause()", "upgradeTo(address)"]],
  USDS: ["0xdC035D45d973E3EC169d2276DDab16f1e407384F", ["rely(address)", "deny(address)", "mint(address,uint256)", "burn(address,uint256)", "upgradeToAndCall(address,bytes)", "permit(address,address,uint256,uint256,uint8,bytes32,bytes32)", "freeze(address)"]],
  USDe: ["0x4c9EDD5852cd905f086C759E8383e09bff1E68B3", ["setMinter(address)", "mint(address,uint256)", "burn(uint256)", "transferOwnership(address)", "acceptOwnership()", "renounceOwnership()", "upgradeToAndCall(address,bytes)", "permit(address,address,uint256,uint256,uint8,bytes32,bytes32)"]],
};
for (const [k, [addr, sigs]] of Object.entries(CITED)) {
  const c = await mod.codeOf(addr);
  console.log(JSON.stringify({ token: k, addr, impl: c.impl, present: sigs.filter((s) => mod.has(c.all, s)), absent: sigs.filter((s) => !mod.has(c.all, s)) }));
}
