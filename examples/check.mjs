// Example tool: answer fidelity. node examples/check.mjs <name>
// Compares examples/<name>/answers.json with the generated decisions.json and prints a
// per-question table plus every mismatch. Exit 1 on any mismatch.
import { readFileSync } from "node:fs";
const name = process.argv[2];
const dir = new URL(`./${name}/`, import.meta.url);
const answers = JSON.parse(readFileSync(new URL("answers.json", dir), "utf8"));
const out = JSON.parse(readFileSync(new URL("decisions.json", dir), "utf8"));
const got = new Map(out.decisions.map((d) => [d.id, d]));
const asked = new Map(answers.decisions.map((d) => [d.id, d]));
const problems = [];
for (const a of answers.decisions) {
  const g = got.get(a.id);
  if (!g) { problems.push(`${a.id}: answered ${a.value} but absent from decisions.json`); continue; }
  if (g.value !== a.value) problems.push(`${a.id}: answered ${a.value}, recorded ${g.value} (${g.status})`);
  else if (g.status !== "answered") problems.push(`${a.id}: answered ${a.value}, recorded as ${g.status}`);
}
const counts = {};
for (const d of out.decisions) counts[d.status] = (counts[d.status] ?? 0) + 1;
console.log(`${name}: ${out.decisions.length} decisions`, counts);
console.log("Not answered by the file:");
for (const d of out.decisions) if (!asked.has(d.id)) console.log(`  ${d.id} = ${d.value}  [${d.status}${d.source ? " from " + d.source : ""}]`);
console.log("Conflicts:", out.conflicts.length ? out.conflicts : "none");
if (problems.length) { console.log("MISMATCHES:"); for (const p of problems) console.log("  " + p); process.exit(1); }
console.log("All answered values recorded as answered.");
