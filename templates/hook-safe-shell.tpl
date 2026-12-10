#!/bin/sh
# Created by {{generator}} (security). {{agent}} PreToolUse hook for Bash.
# Blocks (exit 2, reason on stderr) two shell patterns no decision ever allows:
#   - piping a download into a shell (curl ... | sh, wget ... | bash, and the $(curl ...) form);
#   - a force push (git push --force, -f, +refs); --force-with-lease is allowed because it
#     refuses to overwrite work it has not seen.
# Why: {{rulesFile}} (Security). Supply-chain installs bypass package.json and the audit check;
# force pushes destroy history that a person has not reviewed.
# Input: the tool call JSON on stdin ({ tool_name, tool_input: { command } }). Exit 0 lets the call through.
node -e '
let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let call = {};
  try { call = JSON.parse(raw || "{}"); } catch { process.exit(0); }
  const command = String((call.tool_input || {}).command || "");
  const block = (reason) => { process.stderr.write("hook-safe-shell: " + reason + " ({{rulesFile}}, Security)\n"); process.exit(2); };
  const pipeToShell = /\b(curl|wget|fetch)\b[^|;&]*\|\s*(sudo\s+)?(sh|bash|zsh|dash|ksh|fish|python3?|node|perl)\b|\b(sh|bash|zsh)\s+-c\s+["\x27]?\$\((curl|wget)\b|\b(sh|bash|zsh)\s+<\(\s*(curl|wget)\b/;
  if (pipeToShell.test(command)) block("refusing to pipe a download into a shell; add the dependency to package.json or install it by hand");
  const forcePush = /\bgit\b[^;&|]*\bpush\b[^;&|]*(\s--force(?!-with-lease)\b|\s-[a-zA-Z]*f[a-zA-Z]*\b(?![-\w]*lease)|\s\+[\w\/]+)/;
  if (forcePush.test(command)) block("refusing a force push; use --force-with-lease from your own terminal if history really must change");
  process.exit(0);
});
'
