# @vibesmith/codex

`npx @vibesmith/codex` runs `create-codex-app`: [vibesmith](https://github.com/ozanilbey/vibesmith) with `--agent codex` preset, for Codex. One command asks the product questions a coding agent never asks, then hands Codex a project where every answer is already code, a check or a hook.

```bash
npx @vibesmith/codex <name> "<idea>"
```

The code lives in `@vibesmith/cli`, which installs this command and the others: `npm install -g @vibesmith/cli`. `npx vibesmith` is the same engine with the agent found on your machine.
