// Check which function selectors exist in live Ethereum bytecode (following EIP-1967 proxies).
// Usage: node scripts/check-token-selectors.mjs  (re-run to reproduce the Lab address/function checks)
const RC = [1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n, 0x8an, 0x88n, 0x80008009n, 0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n];
const ROT = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]];
const M = (1n << 64n) - 1n;
const rotl = (x, n) => (n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M);
function keccak256(bytes) {
  const rate = 136, s = Array.from({ length: 5 }, () => Array(5).fill(0n));
  const p = new Uint8Array(Math.ceil((bytes.length + 1) / rate) * rate);
  p.set(bytes); p[bytes.length] ^= 0x01; p[p.length - 1] ^= 0x80;
  for (let o = 0; o < p.length; o += rate) {
    for (let i = 0; i < rate / 8; i++) { let v = 0n; for (let b = 7; b >= 0; b--) v = (v << 8n) | BigInt(p[o + i * 8 + b]); s[i % 5][Math.floor(i / 5)] ^= v; }
    for (let r = 0; r < 24; r++) {
      const C = s.map((c) => c[0] ^ c[1] ^ c[2] ^ c[3] ^ c[4]);
      for (let x = 0; x < 5; x++) { const D = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1); for (let y = 0; y < 5; y++) s[x][y] ^= D; }
      const B = Array.from({ length: 5 }, () => Array(5).fill(0n));
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y][(2 * x + 3 * y) % 5] = rotl(s[x][y], ROT[x][y]);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) s[x][y] = B[x][y] ^ (~B[(x + 1) % 5][y] & M & B[(x + 2) % 5][y]);
      s[0][0] ^= RC[r];
    }
  }
  let out = "";
  for (let i = 0; i < 4; i++) { let v = s[i % 5][Math.floor(i / 5)]; for (let b = 0; b < 8; b++) { out += (v & 0xffn).toString(16).padStart(2, "0"); v >>= 8n; } }
  return out;
}
const sel = (sig) => keccak256(new TextEncoder().encode(sig)).slice(0, 8);
if (sel("transfer(address,uint256)") !== "a9059cbb") throw new Error("keccak self-test failed: " + sel("transfer(address,uint256)"));

const NODES = ["https://eth.drpc.org", "https://ethereum.publicnode.com"];
async function rpc(method, params) {
  for (const u of NODES) {
    try { const r = await fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }); const j = await r.json(); if (j.result != null) return j.result; } catch {}
  }
  return null;
}
const SLOT_IMPL = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const SLOT_OLD = "0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5a723fd8ee048ed3f8c3"; // OZ legacy (USDC FiatTokenProxy)
async function codeOf(addr) {
  const code = (await rpc("eth_getCode", [addr, "latest"])) || "0x";
  let impl = null;
  for (const slot of [SLOT_IMPL, SLOT_OLD]) {
    const v = await rpc("eth_getStorageAt", [addr, slot, "latest"]);
    if (v && BigInt(v) !== 0n) { impl = "0x" + v.slice(-40); break; }
  }
  const implCode = impl ? (await rpc("eth_getCode", [impl, "latest"])) || "0x" : null;
  return { size: (code.length - 2) / 2, impl, implSize: implCode ? (implCode.length - 2) / 2 : null, all: (code + (implCode || "")).toLowerCase() };
}
const has = (all, sig) => all.includes("63" + sel(sig));

const CHECKS = {
  "USDT site 0xdAC17F9d812651e6CE756040495aef5775c94291": ["0xdAC17F9d812651e6CE756040495aef5775c94291", []],
  "USDT real": ["0xdAC17F958D2ee523a2206206994597C13D831ec7", ["destroyBlackFunds(address)", "addBlackList(address)", "setParams(uint256,uint256)", "transfer(address,uint256)"]],
  "BUIDL site 0x7712c342057371f54070a3cb98e3b363bbfaebf1": ["0x7712c342057371f54070a3cb98e3b363bbfaebf1", []],
  "BUIDL real": ["0x7712c34205737192402172409a8F7ccef8aA2AEc", []],
  "USDC": ["0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", ["blacklist(address)", "unBlacklist(address)", "wipeBlacklistedAccount(address)", "transferWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)", "upgradeTo(address)"]],
  "PYUSD": ["0x6c3ea9036406852006290770BEdFcAbA0e23A0e8", ["wipeAccount(address)", "wipeFrozenAddress(address)", "freeze(address)", "freezeAddress(address)"]],
  "USDS real": ["0xdC035D45d973E3EC169d2276DDab16f1e407384F", ["freeze(address)", "deny(address)", "rely(address)", "upgradeToAndCall(address,bytes)"]],
  "USDS old site value": ["0xdC035D45d973E3EC169d2276DDab1ED01e2b3571", []],
  "USDe": ["0x4c9EDD5852cd905f086C759E8383e09bff1E68B3", ["upgradeTo(address)", "upgradeToAndCall(address,bytes)", "setMinter(address)", "mint(address,uint256)"]],
  "DAI": ["0x6B175474E89094C44Da98b954EedeAC495271d0F", []],
};
for (const [label, [addr, sigs]] of Object.entries(CHECKS)) {
  const c = await codeOf(addr);
  const res = Object.fromEntries(sigs.map((s) => [s, has(c.all, s)]));
  console.log(JSON.stringify({ label, addr, bytes: c.size, impl: c.impl, implBytes: c.implSize, ...res }));
}
