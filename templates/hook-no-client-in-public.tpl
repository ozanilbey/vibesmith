#!/bin/sh
# Created by create-claude-app for decision pe.rendering=ssr. Claude Code PreToolUse hook for Edit|Write.
# Blocks (exit 2, reason on stderr) any edit that puts a "use client" directive into a page.tsx
# or layout.tsx under app/(public)/. Why: DECISIONS.md (pe.rendering) says public routes are
# server components so search engines index real content. Interactivity belongs in leaf
# components imported by those pages, not in the page or layout itself.
# Input: the tool call JSON on stdin ({ tool_name, tool_input: { file_path | path, content |
# new_string } }). Exit 0 lets the call through.
node -e '
let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let call = {};
  try { call = JSON.parse(raw || "{}"); } catch { process.exit(0); }
  const input = call.tool_input || {};
  const path = String(input.file_path || input.path || "").replace(/\\/g, "/");
  const content = String(input.content || input.new_string || "");
  const isPublicRoute = /(^|\/)app\/\(public\)\/.*(^|\/)(page|layout)\.tsx$/.test(path) || /(^|\/)app\/\(public\)\/(page|layout)\.tsx$/.test(path);
  const useClient = /^\s*(["\x27])use client\1\s*;?/m.test(content);
  if (isPublicRoute && useClient) {
    process.stderr.write("hook-no-client-in-public: " + path + " is a public route and must stay a server component; move the interactive part into a leaf component (DECISIONS.md, pe.rendering)\n");
    process.exit(2);
  }
  process.exit(0);
});
'
