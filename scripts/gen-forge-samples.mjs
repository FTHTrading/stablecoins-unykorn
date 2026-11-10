// Generates Forge output for two feature sets into test-sol/generated/ so `forge test` compiles and tests it.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import vm from "node:vm";
const src = readFileSync(new URL("../public/lab/js/forge-generator.js", import.meta.url), "utf8");
const ctx = { module: { exports: {} } };
vm.runInNewContext(src + "\nmodule.exports.F = StablecoinForge;", ctx);
const F = ctx.module.exports.F;
mkdirSync(new URL("../test-sol/generated/", import.meta.url), { recursive: true });
const sets = {
  ForgeAllOn: { name: "Reference Institutional Dollar", symbol: "RIDX" },
  ForgeAllOff: { name: "Reference Minimal Dollar", symbol: "RMDX", enablePermit: false, enableBlacklist: false, enableWipe: false, enablePause: false, enableRescuer: false },
};
for (const [file, cfg] of Object.entries(sets)) {
  writeFileSync(new URL(`../test-sol/generated/${file}.sol`, import.meta.url), F.generateSolidityContract(cfg));
  console.log("wrote", file);
}
