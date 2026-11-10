# Proposal: one engine, two front ends

The bank, schema, validator, action executors and templates are agent-agnostic. Only the model
transport, the enforcement extras and the hand-off differ. Build them once.

```
decision-engine/            # the shared package (name later)
  questions/*.yaml          # the bank, moved from create-muse-app
  schema/                   # action union includes add_hook, deny_permission, add_skill
  templates/                # 145+ templates
  src/
    bank.ts                 # load + validate
    ask.ts                  # gates, requires, implies, defaults, a-to-accept
    apply.ts                # the action executors
    aggregate.ts            # package.json, AGENTS.md, CI, env, DECISIONS.md
    model/                  # interface: select(), phrase(), buildPrompt()
      index.ts              # ModelAdapter type + offline adapter
    enforce/                # interface: emit hooks/permissions or no-op
      index.ts

create-muse-app/            # thin front end
  model: OpenAI-compatible chat adapter; Muse-only guard
  enforce: none (agent-agnostic output)
  handoff: print the command

create-claude-app/          # thin front end
  model: `claude -p --output-format json` adapter
  enforce: write .claude/settings.json hooks + permissions, .claude/hooks/*.sh, skills
  handoff: launch `claude` (plan mode default)
```

Rules for the split:

- Bank options may carry `add_hook` / `deny_permission` / `add_skill` actions. Front ends
  without an enforcement adapter skip them and downgrade the option's effective tier
  (blocked becomes gate or advisory), recording that in `DECISIONS.md`. So one bank serves both.
- The validator's gate rule becomes tier-aware: `blocked` requires an `add_hook` or
  `deny_permission`; `gate` requires an `add_check`; `advisory` requires nothing.
- Nothing in the engine imports a provider SDK. Adapters are injected.

Why not just fork create-muse-app: the templates. Two copies of 145 templates drift within a
week.

Order of work if both ship: finish create-muse-app's CLI as the engine plus the Muse front end,
then extract the engine, then add the Claude front end with the enforcement adapter. Extracting
after one consumer exists is cheaper than designing the package boundary up front.
