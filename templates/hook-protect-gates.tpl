#!/bin/sh
# Created by {{generator}} (base). {{agent}} PreToolUse hook for Edit|Write|Bash.
# Blocks (exit 2, reason on stderr) any tool call that would weaken the gates themselves:
#   - an Edit or Write to package.json that removes or changes a check:* script or the check
#     script, or an Edit whose replaced text touches one of those lines;
#   - an Edit or Write to {{settingsFile}} or to anything under {{hooksDir}}/;
#   - a Bash command that rewrites those files (sed -i, tee, redirection, mv, rm, chmod -x).
# Why: {{rulesFile}} says a failing check is not done. A gate that the agent can loosen is not a gate.
# Change a decision with the revisit-decision skill; it regenerates these files on purpose.
# Input: the tool call JSON on stdin ({ tool_name, tool_input: { file_path, content, old_string,
# new_string, command } }). Exit 0 lets the call through.
node -e '
const fs = require("fs");
const path = require("path");
let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let call = {};
  try { call = JSON.parse(raw || "{}"); } catch { process.exit(0); }
  const input = call.tool_input || {};
  const root = (call.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd()).replace(/\\/g, "/");
  const file = String(input.file_path || input.path || "").replace(/\\/g, "/");
  const rel = file.startsWith(root + "/") ? file.slice(root.length + 1) : file;
  const command = String(input.command || "");
  const block = (reason) => { process.stderr.write("hook-protect-gates: " + reason + " ({{rulesFile}}, base rules; use the revisit-decision skill to change a decision)\n"); process.exit(2); };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
  const settingsFile = "{{settingsFile}}", hooksDir = "{{hooksDir}}";
  const guarded = new RegExp("^(" + esc(settingsFile) + "|" + esc(hooksDir) + "/.+)$");
  if (rel && guarded.test(rel)) block("refusing to edit " + rel + "; hooks and permission denials enforce DECISIONS.md");
  if (rel === "package.json") {
    const checkLine = /"check(:[a-z0-9-]+)?"\s*:/;
    if (typeof input.old_string === "string") {
      if (checkLine.test(input.old_string)) {
        const oldChecks = (input.old_string.match(/"check(:[a-z0-9-]+)?"\s*:\s*"[^"]*"/g) || []).sort();
        const newChecks = (String(input.new_string || "").match(/"check(:[a-z0-9-]+)?"\s*:\s*"[^"]*"/g) || []).sort();
        if (JSON.stringify(oldChecks) !== JSON.stringify(newChecks)) block("refusing to change a check:* script in package.json");
      }
    } else if (typeof input.content === "string") {
      let before = {}, after = {};
      try { before = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).scripts || {}; } catch { process.exit(0); }
      try { after = JSON.parse(input.content).scripts || {}; } catch { block("refusing to write a package.json that does not parse"); }
      for (const name of Object.keys(before)) {
        if (!/^check(:|$)/.test(name)) continue;
        if (after[name] !== before[name]) block("refusing to remove or change script \"" + name + "\" in package.json");
      }
    }
  }
  if (command) {
    const touchesGuarded = new RegExp(esc(settingsFile) + "|" + esc(hooksDir) + "\\b").test(command);
    const writes = new RegExp("\\b(sed\\s+-i|tee|mv|rm|cp|chmod|truncate|perl\\s+-[a-z]*i|>>?)\\b|>>?\\s*\\S*" + esc(hooksDir.split("/")[0]) + "/").test(command);
    if (touchesGuarded && writes) block("refusing a shell command that rewrites " + settingsFile + " or a hook script");
    if (/package\.json/.test(command) && /\b(sed\s+-i|perl\s+-[a-z]*i)\b/.test(command)) block("refusing a shell command that rewrites package.json; edit it with the Edit tool so the change can be checked");
    if (/\bnpm\s+pkg\s+(set|delete)\b[^;&|]*\bscripts\.check\b/.test(command)) block("refusing to change a check:* script through npm pkg; use the revisit-decision skill to change a decision");
  }
  process.exit(0);
});
'
