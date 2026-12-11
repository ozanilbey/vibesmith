#!/usr/bin/env node
// Bin: create-claude-app, the alias package. The engine from @vibesmith/cli with --agent claude preset; the bare flag still wins if given.
if (!process.argv.some((a) => a === "--agent" || a.startsWith("--agent=") || ["--claude", "--codex", "--grok", "--gemini", "--muse"].includes(a))) process.argv.push("--agent", "claude");
await import("@vibesmith/cli/cli");
