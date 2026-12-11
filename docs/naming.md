# Naming: packages, commands, scope

Ozan's table of candidate names (2026-12-09), with the facts checked against the npm registry the
same day and the discussion under it. Decided items move to `docs/decisions.md` (D23 so far); this
file keeps the alternatives and the reasons, so the next agent's package does not reopen them.

## Settled in discussion (2026-12-09)

Ozan prefers short package names; the sections below this one are the discussion that led here and
stay for the record, old scope names included. What is settled:

| Package | Bin(s) | Role |
| --- | --- | --- |
| `@vibesmith/cli` | `vibesmith`, `create-claude-app`, `create-codex-app`, `create-grok-app`, `create-gemini-app`, `create-muse-app` | all the code; the global install (D28, 2026-12-11) |
| `vibesmith` | `vibesmith` | the `npx` entry, auto-selects; a thin alias of `cli`, under `packages/vibesmith/` |
| `@vibesmith/claude`, `@vibesmith/codex`, `@vibesmith/grok`, `@vibesmith/gemini`, `@vibesmith/muse` | `create-<agent>-app` | thin one-bin aliases of `cli`, under `packages/<agent>/` |

- **`npx` and the bare name.** `npx vibesmith` can only run a package literally named `vibesmith`,
  so the bare name must exist; it is a thin alias of `@vibesmith/cli`, which holds the code and
  every bin for global install (D28; for a few hours on 2026-12-11 the code was in the bare package,
  D27). `@vibesmith/auto` is not needed. The scoped agent aliases exist because `npx @vibesmith/codex`
  must resolve one bin.
- **Long aliases later, if wanted:** `@vibesmith/create-claude-app` and friends, for the `npm create`,
  `yarn create` and `pnpm create` spellings, which prepend `create-` to what you type. The
  create-prefixed short form (`create-claude`) was considered and rejected as neither convention.
- **Flags:** `--agent <name>` canonical, `--claude`, `--codex`, `--muse` as sugar for it.
- **Auto-select:** the default of `vibesmith` (built 2026-12-11, D27); one agent installed means
  use it and say so; several with a person present means ask; several under `--yes` means stop
  and name the flag; none means offline with a generic `AGENTS.md` and no hooks.
- **Repository:** one, named after the scope. The root is `@vibesmith/cli`; the aliases, bare
  `vibesmith` included, live in `packages/<name>/`, three files each. `create-muse-app` stays frozen.
- **Dispute of the bare name:** deferred until the other packages exist.

**The scope is `vibesmith`**, registered by Ozan as an npm organisation on 2026-12-09 after the
search below. `vibe-cli` turned out to be an empty organisation (npm disputes cover package names,
not accounts) and `vibecli` was taken too; `vibeng` (vibe engineering) and `vibeneer` were judged
forced on a cold reading; `vibesmith` reads without explanation, has no software product or
company behind it on the web (the search results are music pages that match "vibe" alone), and
was free as a scope and as `vibesmith.dev`. Its `.com` is in use since 2019 and expires
2027-09-07; a backorder is the only way to be in line for it. The command is `vibesmith` for the
router, not `vibe`: the live `vibe-cli` package already installs a `vibe` bin, and two tools on
one PATH with the same bin name collide silently. Grok Build (Cursor's new name since 2026-11-30)
joins the agent list as `@vibesmith/grok`, bin `create-grok-app`, flag `--grok`, with `--cursor`
kept as an alias for a while.

**Domains and homes for a website (checked 2026-12-09 through the registries' RDAP and whois).**
Every candidate's `.com` is taken; `vibeng.com` has been registered since 1997 and is in use,
`vibesmith.com` since 2019 and in use, `vibeneer.com` since 2025 and parked. The `.ai` and
`.dev` endings are where the choice is, and `js.org` gives any JavaScript project a free
`<name>.js.org` subdomain, none of the candidates taken there.

| Name | .ai | .dev | .sh | .app | npm scope | GitHub account | vercel.app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `vibeng` | free | taken | free | free | free | taken | taken |
| `vibeneer` | free | free | free | free | free | taken | free |
| `vibeground` | free | free | free | free | free | taken | not checked |
| `vibesmith` | taken | free | free | taken | free | taken | taken |
| `vibeprep` | taken | free | free | free | free | free | not checked |
| `vibefirst` | taken | free | free | free | free | free | not checked |
| `vibewright` | taken | taken | free | free | not checked | taken | taken |
| `vibespec` | taken | taken | free | taken | free | taken | not checked |

Not yet checked as scopes: `vibeguard`, `vibeworks`, `sanevibe`, `vibewise`, `vibecraft`,
`vibestack`, `askfirst` (the last four exist as bare packages). The GitHub account of the same
name is taken for every candidate except `vibeprep`, `vibefirst` and `sanevibe`, which matters
only if the repository should sit under an organisation of that name rather than under Ozan's
account. The choice is deliberately unhurried; everything above survives whichever is chosen.

## The table (Ozan's original)

| Agent | Package name | Alternative package name | Command | Secondary command | Alternative secondary command |
| --- | --- | --- | --- | --- | --- |
| Claude Code | `@vibe-cli/claude` | `@vibe-cli/create-claude-app` | `create-claude-app` | `create-vibe-app --claude` | `vibe --claude` |
| Codex | `@vibe-cli/codex` | `@vibe-cli/create-codex-app` | `create-codex-app` | `create-vibe-app --codex` | `vibe --codex` |
| Muse Code | `@vibe-cli/muse` | `@vibe-cli/create-muse-app` | `create-muse-app` | `create-vibe-app --muse` | `vibe --muse` |
| Auto-select | | | `create-vibe-app` | `create-vibe-app --auto` | `vibe --auto`, `vibe` |

Auto-select looks for the coding assistants already installed (`claude`, `codex`, `muse` on the
PATH), uses the one it finds, and asks which to use when it finds more than one.

## What the registry says (2026-12-09)

| Name | State | Consequence |
| --- | --- | --- |
| `create-claude-app` | taken: a one-file placeholder, published 2025-10-22 by a third party | `npx create-claude-app` can never be ours without a dispute |
| `create-vibe-app` | taken: a Next.js template tool at 1.0.3, published 2025-04-22 | `npx create-vibe-app` likewise |
| `vibe` | taken: a jQuery-era CSS module | only matters for `npx vibe`; a `vibe` bin inside our package is unaffected |
| `vibe-cli` | taken: an unrelated CLI at 0.14.x | the bare package name, not the scope: scopes are npm users or organisations, and `@vibe-cli/...` holds no packages today |
| `@vibe-cli/*` | no packages; whether the organisation name is free shows only after `npm login` | first thing to check when publishing |

Two rules of npm's shape the choice:

- **The command is the `bin` key, not the package name.** `npm install -g @vibe-cli/anything` puts
  `create-claude-app` on the PATH if that is what the package's `bin` declares, and
  `npx @vibe-cli/anything` runs the package's single bin whatever it is called. So the command column
  is free: every row's command works under either package name.
- **`npm create <x>` adds `create-` for you.** `npm create @vibe-cli/claude-app` runs the package
  `@vibe-cli/create-claude-app`; `npm create @vibe-cli/claude` would look for `@vibe-cli/create-claude`,
  which the short name does not provide. Only the long package names get the `npm create` spelling.

## Discussion

**Package name: long or short.** The short names read better in a list and would be what the
scope's own README shows. The long names are the ones `npm create` can reach, match the command
one for one (`@vibe-cli/create-claude-app` installs `create-claude-app`), and tell a reader on
npmjs.com what the package does before the description loads. Publishing both doubles every
release for a cosmetic gain. Recommendation: the long names are the packages; the short names stay
unpublished unless a reason appears, and D23 records the long name for Claude. If Ozan prefers the
short names as the packages, it is one field in `package.json` and one line in D23; nothing else
in the repository knows the package name.

**Flags: `--claude` or `--agent claude`.** The roadmap (`docs/roadmap-core.md`) wrote `--agent
claude|codex|muse`; the table writes `--claude`. One flag per agent reads well in a command and is
what people will type; `--agent <name>` is one flag however many agents there are and is what a
script or a config file wants. Recommendation: accept both and document the short form; the short
form is sugar for the long one, so the resolver sees one value either way.

**The router's names.** `create-vibe-app` is gone on npm, so the router cannot be reached as
`npx create-vibe-app`; as a `bin` of a scoped package it is fine, and so is `vibe`. The scoped name
that gives both `npm create @vibe-cli/app` and the two bins is `@vibe-cli/create-app`; free today.
`vibe` as a bin name is short enough to collide with other tools on a developer's PATH (the npm
package `vibe` has no bin, so not that one); it is the alias to keep optional, not the one to
document first.

**Separate packages or one.** The roadmap left open whether the per-agent names are packages of
their own or bins of the router. With the core extracted (phase 1), a per-agent package is a
one-line bin that calls the router with its flag preset, which costs a `package.json` per agent and
nothing else, and gives each agent its own npm page and `npm create` spelling. One package with
four bins is one release and one page. Recommendation: separate thin packages once the router
exists; until then `@vibe-cli/create-claude-app` is the whole thing, and that is what ships first.

**Auto-select and `--yes`.** Detecting installed assistants is the right default for a person at a
keyboard. In a non-interactive run (`--yes`, an answers file, CI) a prompt cannot appear, and
guessing between two installed agents is the kind of decision this tool exists to refuse. Rule:
with several found and no way to ask, stop and name the flag to pass; with none found, run offline
with a generic `AGENTS.md` and no hooks, as the Muse version already does; with one found, use it
and say so. `--auto` is the explicit spelling of the default and is accepted for scripts that want
to state it.

**Which form to lead with: `create-xyz-app` or `vibe --xyz`.** Ozan asked which I would prefer.
`create-xyz-app`, for four reasons. It is the convention people already know (`create-next-app`,
`create-vite`, `create-t3-app`), so nobody learns a new word to find or remember it, and
`npm create` reaches it without a global install. It says which agent it targets in the command
itself, so a README, a blog post or a search result for "create-codex-app" lands on the right thing;
`vibe --codex` hides the agent in a flag. The agent-specific packages then have a reason to exist
as packages, with their own npm pages. And this tool's pitch is that it is for engineers who
distrust vibe-coding; the scope name carries that joke lightly, a command called `vibe` tells it
twice and risks being read as the opposite. `vibe --xyz` is still worth having, as the router's
short alias for people who have installed it globally and type it daily, and `vibe` alone as the
auto-select spelling is pleasant. Lead the documentation with `create-xyz-app`, list `vibe` as the
alias, and let usage decide whether the alias earns the first line later.

**Open until publishing.** Whether the `vibe-cli` organisation is free on npm. Everything above
survives a rename of the scope; only the strings change.
