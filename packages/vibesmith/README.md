# vibesmith

A scaffolder that asks the product questions a coding agent never asks, before the agent writes a
line. One command for Claude Code, Codex, Grok Build, Gemini CLI or Muse Code: it finds the agent on
your machine, asks you the questions, and hands the agent a project where every answer is already
code, a check or a hook. The model asks, rules decide, hooks enforce.

```bash
npx vibesmith                          # finds the coding agent you have, asks what you are building
npx vibesmith <name> "<idea>"          # the same with both given up front
npx vibesmith --codex                  # for one agent in particular (--claude, --grok, --gemini, --muse)
npm install -g @vibesmith/cli          # then: vibesmith, create-claude-app, create-codex-app, …
```

This package is the `npx` entry; the engine and every command live in
[`@vibesmith/cli`](https://www.npmjs.com/package/@vibesmith/cli). The full README is at
[github.com/ozanilbey/vibesmith](https://github.com/ozanilbey/vibesmith#readme).
