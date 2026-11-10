// Independent FORGE Phase 4 re-review, range e7efe52..b7fa815 (public/lab/js/forge-generator.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import vm from "node:vm";

const root = new URL("../../", import.meta.url);
const src = readFileSync(new URL("public/lab/js/forge-generator.js", root), "utf8");
const ctx = { module: { exports: {} } };
vm.runInNewContext(src + "\nmodule.exports.F = StablecoinForge;", ctx);
const F = ctx.module.exports.F;
const KEYS = ["enablePermit", "enableBlacklist", "enableWipe", "enablePause", "enableRescuer"];
const hasForge = spawnSync("forge --version", { shell: true }).status === 0;
const NASTY = ["X */ contract Injected {} /*", 'Q" ; } contract Z { //', "`${process.exit()}`", "Line\nBreak", "1USD", "$$$", "", "\u202Eevil", "A".repeat(500)];

function build(files) {
  const dir = mkdtempSync(join(tmpdir(), "forge-r2-"));
  try {
    mkdirSync(join(dir, "src"));
    for (const [n, c] of Object.entries(files)) writeFileSync(join(dir, "src", n), c);
    const r = spawnSync(`forge build --use 0.8.24 --root "${dir}" --contracts src`, { shell: true, encoding: "utf8", env: { ...process.env, FOUNDRY_DISABLE_NIGHTLY_WARNING: "1" } });
    return { ok: r.status === 0, out: (r.stdout + r.stderr).split("\n").filter((l) => /Error|-->/.test(l)).slice(0, 3).join(" | ") };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("HELD: all 32 UI combinations and hostile name/symbol inputs compile, in one forge build", { skip: !hasForge && "forge not on PATH" }, () => {
  const files = {};
  for (let m = 0; m < 32; m++) {
    const cfg = { name: "Review Dollar", symbol: "RV" + m };
    KEYS.forEach((k, i) => (cfg[k] = !!(m & (1 << i))));
    files[`C${m}.sol`] = F.generateSolidityContract(cfg).replace("abstract contract Initializable", `abstract contract Initializable${m}`).replace(/is Initializable \{/, `is Initializable${m} {`).replace("library Address", `library Address${m}`).replace(/Address\.isContract/g, `Address${m}.isContract`);
  }
  NASTY.forEach((n, i) => {
    files[`N${i}.sol`] = F.generateSolidityContract({ name: n, symbol: n }).replace("abstract contract Initializable", `abstract contract InitializableN${i}`).replace(/is Initializable \{/, `is InitializableN${i} {`).replace("library Address", `library AddressN${i}`).replace(/Address\.isContract/g, `AddressN${i}.isContract`).replace(/contract (\w+)Token is/, `contract $1TokenN${i} is`);
  });
  const r = build(files);
  assert.ok(r.ok, r.out);
  for (const n of NASTY) {
    const c = F.generateSolidityContract({ name: n, symbol: n });
    // the text may survive inside the NatSpec comment; what matters is no new declaration and no comment break-out
    assert.equal((c.match(/^\s*(abstract )?contract |^\s*library /gm) || []).length, 3, "extra declaration via " + JSON.stringify(n));
    assert.equal((c.match(/\*\//g) || []).length, (F.generateSolidityContract({}).match(/\*\//g) || []).length, "comment break-out via " + JSON.stringify(n));
  }
  const dep = F.generateDeploymentScript({ name: 'a"); require("child_process").exec("x"); ("', symbol: "S", decimals: "6); evil(" });
  assert.ok(!dep.includes('require("child_process")') && !dep.includes("evil("), "deploy script injection");
});

test("HELD: setters only emitted for enabled roles; wipe forced off without blacklist", () => {
  const off = F.generateSolidityContract({ enableBlacklist: false, enablePause: false, enableRescuer: false, enableWipe: true });
  for (const f of ["setBlacklister", "setPauser", "setRescuer", "wipeBlacklistedAccount"]) assert.ok(!off.includes("function " + f), f);
});
