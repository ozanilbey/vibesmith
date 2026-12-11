#!/usr/bin/env node
// Bin: create-gemini-app. The same engine with --agent gemini preset; the bare flag still wins if given.
if (!process.argv.some((a) => a === "--agent" || a.startsWith("--agent=") || ["--claude", "--codex", "--grok", "--gemini", "--muse"].includes(a))) process.argv.push("--agent", "gemini");
await import("../dist/cli.js");
