#!/usr/bin/env node
// Bin: create-muse-app. The same engine with --agent muse preset; the bare flag still wins if given.
if (!process.argv.some((a) => a === "--agent" || a.startsWith("--agent=") || ["--claude", "--codex", "--grok", "--gemini", "--muse"].includes(a))) process.argv.push("--agent", "muse");
await import("../dist/cli.js");
