---
name: revisit-decision
description: Use when a task seems to require deviating from a decision recorded in DECISIONS.md or decisions.json (rendering mode, auth, tenancy, database, pricing, hosting, checks, hooks). Re-asks that one question, records the new answer, and applies the delta instead of working around the decision.
---

# Revisit one decision

{{name}} was scaffolded by create-claude-app from the answers in `decisions.json`. Every rule
in `CLAUDE.md`, every `check:*` script and every hook in `.claude/settings.json` follows from one
of those answers. When a task seems to need something a decision rules out, do not work around
the rule and do not edit the gate. Change the decision, then let the engine apply the delta.

## 1. Find the decision

Read `decisions.json`. Find the entry whose `id` covers what you want to change (ids are
`<domain>.<topic>`, for example `pe.rendering`, `pe.tenancy`, `do.hosting`). Read its section in
`DECISIONS.md`: the question, the current value, its status (answered, implied, defaulted, not
applicable) and the consequence of the current answer. If the status is `implied`, the entry's
`source` names the decision that implied it; that one may be the decision to revisit instead.

## 2. Re-ask the question

Ask the engineer the question in `DECISIONS.md` as written, with the current answer, the reason
you want to change it, and what the change costs. Use the AskUserQuestion tool when available;
otherwise stop and ask in plain text. Do not proceed on your own judgement: the whole point of the
decision record is that a person made the call.

If the engineer keeps the current answer, stop here and find a way to do the task inside the
rule. If there is none, say so and leave the task undone.

## 3. Record the new answer

Edit `decisions.json`: set the entry's `value` to the new option value and its `status` to
`answered`; remove `source` if present. Leave every other entry alone. The option values for each
question are listed in `DECISIONS.md` only for the chosen one; the full list is in the
create-claude-app bank (`npx create-claude-app --help` shows the repo; `docs/bank.md` there lists
every value). If you do not know the exact value, ask.

## 4. Apply the delta

Replay the updated answers into a scratch folder and diff it against this project:

```bash
npx create-claude-app@latest {{name}} --answers decisions.json --depth quick --offline --no-scaffold --no-install --dir /tmp/revisit-{{name}}
diff -ru --exclude=node_modules --exclude=.next --exclude=.git . /tmp/revisit-{{name}}/{{name}} | head -200
```

Everything the new answer adds appears in the scratch copy: new files, rules in `CLAUDE.md`,
`check:*` scripts, env variables, hooks and denials in `.claude/settings.json`, and the updated
`DECISIONS.md`. Copy those over. Files the old answer created and the new one does not are
listed by the diff as present only here; remove them unless they hold application code written
since. `DECISIONS.md` and `decisions.json` are always taken from the scratch copy, so the record
matches the code. Implied decisions are recomputed by the replay; if one changed, the diff shows
it and the same rule applies.

The hooks that protect `.claude/settings.json`, `.claude/hooks/` and `check:*` scripts refuse
edits from the agent by design. Ask the engineer to copy those particular files from the scratch
folder, or to run the two commands above themselves. Then run `npm run check`.

## 5. Finish

Tell the engineer which decision changed, from what to what, which files changed, and that
`npm run check` passes. Delete `/tmp/revisit-{{name}}`.
