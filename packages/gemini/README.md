# @vibesmith/gemini

`npx @vibesmith/gemini` runs `create-gemini-app`: [vibesmith](https://github.com/ozanilbey/vibesmith) with `--agent gemini` preset, for Gemini CLI. One command asks the product questions a coding agent never asks, then hands Gemini CLI a project where every answer is already code, a check or a hook.

```bash
npx @vibesmith/gemini <name> "<idea>"
```

The code lives in `@vibesmith/cli`, which installs this command and the others: `npm install -g @vibesmith/cli`. `npx vibesmith` is the same engine with the agent found on your machine.
