#!/usr/bin/env node
// Bin: create-grok-app. The same engine with --agent grok preset; the bare flag still wins if given.
if (!process.argv.some((a) => a === "--agent" || a.startsWith("--agent=") || ["--claude", "--codex", "--grok", "--gemini", "--muse"].includes(a))) process.argv.push("--agent", "grok");
await import("../dist/cli.js");
