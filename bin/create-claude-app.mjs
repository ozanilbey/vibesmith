#!/usr/bin/env node
// Bin: create-claude-app. The same engine with --agent claude preset; the bare flag still wins if given.
if (!process.argv.some((a) => a === "--agent" || a.startsWith("--agent=") || ["--claude", "--codex", "--grok", "--gemini", "--muse"].includes(a))) process.argv.push("--agent", "claude");
await import("../dist/cli.js");
