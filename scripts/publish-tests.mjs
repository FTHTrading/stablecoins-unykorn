// Copies the security tests into public/contracts/tests/ with imports rewritten so they compile
// from the served layout (/contracts/*.sol, /contracts/archive/*.sol). Re-run after changing tests.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const out = new URL("../public/contracts/tests/", import.meta.url);
mkdirSync(out, { recursive: true });
const files = [["test-sol/QuantumShieldedDollar.t.sol", "QuantumShieldedDollar.t.sol"], ["test-sol/RolesAndQuotas.t.sol", "RolesAndQuotas.t.sol"], ["test-sol-v1/QuantumShieldedDollarV1Exploits.t.sol", "QuantumShieldedDollarV1Exploits.t.sol"]];
for (const [src, dst] of files) {
  const t = readFileSync(new URL("../" + src, import.meta.url), "utf8").replaceAll('"../public/contracts/archive/', '"../archive/').replaceAll('"../public/contracts/', '"../');
  writeFileSync(new URL(dst, out), "// Published copy. Compile from a folder containing /contracts as served, with forge-std remapped.\n" + t);
  console.log("published", dst);
}
