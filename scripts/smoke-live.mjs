// Runs the live proof layer against real public nodes (no KV) and prints a summary.
import { proof } from "../src/live.js";
const d = await proof({});
console.log(JSON.stringify({ summary: d.summary, txs: d.transactions.map(t => [t.label, t.status, t.ledger]), accounts: d.accounts }, null, 1));
