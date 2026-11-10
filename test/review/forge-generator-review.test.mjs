// Independent FORGE Phase 4 review, range db2d2dd..b591cdf (public/lab/js/forge-generator.js).
// Compiles generator output for every one of the 32 checkbox combinations the Lab UI allows
// (public/lab/index.html: five independent checkboxes). Requires `forge` on PATH.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import vm from "node:vm";

const src = readFileSync(new URL("../../public/lab/js/forge-generator.js", import.meta.url), "utf8");
const ctx = { module: { exports: {} } };
vm.runInNewContext(src + "\nmodule.exports.F = StablecoinForge;", ctx);
const F = ctx.module.exports.F;
const KEYS = ["enablePermit", "enableBlacklist", "enableWipe", "enablePause", "enableRescuer"];
const hasForge = spawnSync("forge", ["--version"], { shell: true }).status === 0;

function compiles(code) {
  const dir = mkdtempSync(join(tmpdir(), "forge-review-"));
  try {
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src", "T.sol"), code);
    const r = spawnSync("forge", ["build", "--use", "0.8.24", "--root", dir, "--contracts", "src"], { shell: true, encoding: "utf8", env: { ...process.env, FOUNDRY_DISABLE_NIGHTLY_WARNING: "1" } });
    return { ok: r.status === 0, out: (r.stdout + r.stderr).split("\n").filter((l) => /Error|-->|\^/.test(l)).slice(0, 4).join(" | ") };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("FINDING I-5: every UI-reachable feature combination compiles (wipe without blacklist does not)", { skip: !hasForge && "forge not on PATH" }, () => {
  const broken = [];
  for (let m = 0; m < 32; m++) {
    const cfg = { name: "Review Dollar", symbol: "RVW" };
    KEYS.forEach((k, i) => (cfg[k] = !!(m & (1 << i))));
    const r = compiles(F.generateSolidityContract(cfg));
    if (!r.ok) broken.push(KEYS.filter((k) => cfg[k]).join("+") + " :: " + r.out);
  }
  assert.deepEqual(broken, [], `${broken.length}/32 combinations do not compile:\n` + broken.join("\n"));
});

test("FINDING M-c: disabled features still emit owner setters for roles that have no power", () => {
  const code = F.generateSolidityContract({ name: "Min", symbol: "MIN", enablePermit: false, enableBlacklist: false, enableWipe: false, enablePause: false, enableRescuer: false });
  const dangling = ["setBlacklister", "setPauser", "setRescuer"].filter((f) => code.includes("function " + f));
  assert.deepEqual(dangling, [], "setters emitted for disabled roles: " + dangling.join(", "));
});

test("FINDING M-d: user-supplied name/symbol are interpolated into Solidity unescaped", () => {
  const code = F.generateSolidityContract({ name: "X */ contract Injected {} /*", symbol: "1USD" });
  assert.ok(!code.includes("contract Injected {}") , "name closes the NatSpec comment and injects code");
  assert.ok(!/contract 1USDToken/.test(code), "symbol starting with a digit yields an invalid contract identifier");
});
