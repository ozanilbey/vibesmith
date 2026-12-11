#!/usr/bin/env node
// Bin: create-grok-app, the alias package. The engine from @vibesmith/cli with --agent grok preset; the bare flag still wins if given.
if (!process.argv.some((a) => a === "--agent" || a.startsWith("--agent=") || ["--claude", "--codex", "--grok", "--gemini", "--muse"].includes(a))) process.argv.push("--agent", "grok");
await import("@vibesmith/cli/cli");
