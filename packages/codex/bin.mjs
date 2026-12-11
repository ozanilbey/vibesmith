#!/usr/bin/env node
// Bin: create-codex-app, the alias package. The engine from @vibesmith/cli with --agent codex preset; the bare flag still wins if given.
if (!process.argv.some((a) => a === "--agent" || a.startsWith("--agent=") || ["--claude", "--codex", "--grok", "--gemini", "--muse"].includes(a))) process.argv.push("--agent", "codex");
await import("@vibesmith/cli/cli");
