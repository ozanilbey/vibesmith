#!/usr/bin/env node
// Entry: the interactive run from idea to hand-off, step by step as docs/flow.md numbers them.
// Prompts and spinners live here and nowhere else; every decision goes through resolve.ts.

// Modules
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import * as p from "@clack/prompts";
import pc from "picocolors";
import YAML from "yaml";

// Engine and adapters
import { AGENT_NAMES, agentByName, detectAgents, noAgent, offlineAdapter, type AgentAdapter, type ModelAdapter, type SelectResult } from "./adapters/index.js";
import { renderDecisionsMd, type RunMeta } from "./aggregate.js";
import { buildPlan, type Plan } from "./apply.js";
import { BankError, gatedDomains, loadBank, recommendedValue } from "./bank.js";
import { materialize } from "./materialize.js";
import { fixedBuildPromptHeader, templatedBuildPrompt } from "./prompts.js";
import { answer, createRun, estimateRemaining, finalize, nextQuestion, replay, requiresState, selectDomain, skipDomain } from "./resolve.js";
import { formatProject, npmInstall, runCheck, runScaffold } from "./scaffold.js";
import type { Bank, Depth, Domain, Question, RunState } from "./types.js";

// Flags
const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    depth: { type: "string" },
    yes: { type: "boolean", default: false },
    domains: { type: "string" },
    answers: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    offline: { type: "boolean", default: false },
    "no-scaffold": { type: "boolean", default: false },
    "no-install": { type: "boolean", default: false },
    build: { type: "boolean", default: false },
    agent: { type: "string" },
    claude: { type: "boolean", default: false },
    codex: { type: "boolean", default: false },
    grok: { type: "boolean", default: false },
    gemini: { type: "boolean", default: false },
    muse: { type: "boolean", default: false },
    dir: { type: "string" },
    help: { type: "boolean", short: "h", default: false },
  },
});

// The agent: every agent-specific decision from here on goes through this adapter. --agent <name> is
// the flag; --claude, --codex, --grok, --gemini and --muse are sugar for it (docs/naming.md). With
// neither, the run starts by looking for the agents' binaries (chooseAgent below).
let namedAgent: AgentAdapter | null = null;
try {
  const sugar = AGENT_NAMES.filter((n) => flags[n as keyof typeof flags] === true);
  const named = [...(flags.agent ? [String(flags.agent)] : []), ...sugar];
  if (new Set(named).size > 1) throw new Error(`One agent at a time: ${named.map((n) => `--${n}`).join(" and ")} name different ones.`);
  if (named[0]) namedAgent = agentByName(named[0]);
} catch (e) {
  p.cancel(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
let words = (namedAgent ?? noAgent).context.words;

// Help
if (flags.help) {
  console.log(`${words.generator} <name> ["idea"]

  --depth quick|standard|thorough   how many questions (default: asked)
  --yes                             accept every recommended answer, no prompts
  --domains pm,ad,ds,pe,do          only these domains; others take defaults
  --answers decisions.json          replay a previous run, non-interactive; questions the file does
                                    not answer take their default (add --yes for the recommended answer)
  --dry-run                         plan only; write nothing
  --offline                         do not use a model even if one is available
  --no-scaffold                     skip create-next-app (for tests)
  --no-install                      skip npm install and the final check
  --build                           hand off to the agent in build mode instead of plan mode
  --agent ${AGENT_NAMES.join("|").padEnd(25)} the coding agent the project is for (default: the one installed; asked if several)
  ${AGENT_NAMES.map((n) => `--${n}`).join(" ").padEnd(33)} the same, one flag per agent
  --dir <path>                      parent directory (default: cwd)

Model: ${words.agent} itself, headless with your existing login, when installed; otherwise offline
with generic wording. The model never decides anything.
`);
  process.exit(0);
}

const DOMAIN_ALIASES: Record<string, string> = { pm: "product-management", ad: "administration", ds: "design", pe: "product-engineering", do: "devops" };

// The run
async function main() {
  p.intro(pc.bgCyan(pc.black(` ${words.generator} `)) + pc.dim("  the model asks, rules decide, hooks enforce"));

  // 0a. The agent, when no flag named one
  const agent = namedAgent ?? (await chooseAgent());
  words = agent.context.words;

  let bank: Bank;
  try {
    bank = await loadBank({ words });
  } catch (e) {
    p.cancel(e instanceof BankError ? e.message : String(e));
    process.exit(1);
  }
  await applyPersonalDefaults(bank);

  // 0. Idea and name
  let name = positionals[0];
  let idea = positionals[1];
  if (!idea) {
    const v = await p.text({ message: "What are you building? One line.", placeholder: "a marketplace where researchers publish and sell fine-tuned models", validate: (s) => (s && s.trim().length > 8 ? undefined : "Say a little more; the questions depend on it.") });
    exitIfCancelled(v);
    idea = String(v).trim();
  }
  if (!name) {
    const v = await p.text({ message: "Project folder name", initialValue: folderNameFor(idea), validate: (s) => (/^[a-z0-9][a-z0-9-]*$/.test(s ?? "") ? undefined : "lowercase letters, digits and dashes") });
    exitIfCancelled(v);
    name = String(v).trim();
  }
  const targetDir = resolve(flags.dir ?? process.cwd(), name);
  if (existsSync(targetDir) && !flags["dry-run"]) {
    p.cancel(`${targetDir} already exists.`);
    process.exit(1);
  }

  // 0b. Depth
  let depth = flags.depth as Depth | undefined;
  if (!depth && !flags.yes && !flags.answers) {
    const v = await p.select<Depth>({
      message: "How thorough?",
      options: [
        { value: "standard", label: "Standard", hint: "each area shows its topics, pre-ticked for your idea" },
        { value: "quick", label: "Quick", hint: "only the essentials, 5 to 8 questions, the rest defaults" },
        { value: "thorough", label: "Thorough", hint: "every question, about 37" },
      ],
    });
    exitIfCancelled(v);
    depth = v as Depth;
  }
  depth ??= "standard";

  // 2. Model
  const model = await pickModel(agent, flags.offline);
  if (model.name === "offline") p.log.info(pc.dim(flags.offline ? "Offline by request; generic wording." : `${agent.handoff.label} not found; running offline with generic wording.`));
  else p.log.info(pc.dim(`Model: ${model.name}. It picks and words questions; it decides nothing.`));

  // 3. Select
  let selection: SelectResult | null = null;
  if (model.name !== "offline") {
    const s = p.spinner();
    s.start("Reading your idea");
    selection = await model.select(idea, bank);
    s.stop(selection ? `Pre-selected ${selection.ask.length} of ${bank.questions.size} questions for this idea` : "Could not classify questions; everything pre-ticked");
  }

  // Replay: answers in dependency order (resolve.ts replay); implied and defaulted entries in the
  // file are not replayed, they fall out of the answers again.
  const run = createRun(bank);
  if (flags.answers) {
    const data = JSON.parse(await readFile(flags.answers, "utf8")) as { decisions: { id: string; value: string; status: string }[] };
    replay(bank, run, data.decisions.filter((d) => d.status === "answered"), flags.yes ? recommendedValue : undefined);
  }

  const onlyDomains = flags.domains ? new Set(flags.domains.split(",").map((d) => DOMAIN_ALIASES[d.trim()] ?? d.trim())) : null;
  const phrased = new Map<string, { prompt: string; labels: Map<string, string> }>();
  // --yes answers every remaining question with the recommended option. --answers alone asks
  // nothing and leaves what the file does not answer to finalize, which records it as defaulted.
  let acceptAllRun = flags.yes;
  const replayOnly = Boolean(flags.answers) && !flags.yes;

  // 4. Domain by domain
  for (const domain of gatedDomains(bank)) {
    if (onlyDomains && !onlyDomains.has(domain.domain)) {
      skipDomain(bank, run, domain.domain);
      continue;
    }
    const preTicked = preTickedTopics(domain, selection, depth);
    if (acceptAllRun || replayOnly) {
      selectDomain(bank, run, domain.domain, preTicked);
      if (replayOnly) continue;
    } else {
      const decided = domain.questions.filter((q) => run.decisions.has(q.id));
      if (decided.length) p.log.step(pc.dim(`Already decided: ${decided.map((q) => `${q.topic} (${run.decisions.get(q.id)!.value}, ${run.decisions.get(q.id)!.status === "implied" ? "from " + run.decisions.get(q.id)!.source : "answered"})`).join(", ")}`));
      const askable = domain.questions.filter((q) => !run.decisions.has(q.id));
      if (!askable.length) continue;
      const v = await p.multiselect<string>({
        message: `${domain.gate!.prompt} ${pc.dim("(space to toggle, a for all, enter to continue; none = skip)")}`,
        options: askable.map((q) => ({ value: q.id, label: q.topic, hint: selectionHint(q, selection) })),
        initialValues: preTicked.filter((id) => askable.some((q) => q.id === id)),
        required: false,
      });
      exitIfCancelled(v);
      const chosen = v as string[];
      if (!chosen.length) {
        skipDomain(bank, run, domain.domain);
        p.log.info(pc.dim(domain.gate!.skip_note.trim().replace(/\s+/g, " ")));
        continue;
      }
      selectDomain(bank, run, domain.domain, chosen);
    }

    // Questions of this domain (plus any pulled forward)
    let acceptDomain = acceptAllRun;
    let asked = 0;
    for (;;) {
      const next = nextQuestion(bank, run);
      if (!next) break;
      const q = next.question;
      if (acceptDomain) {
        answer(bank, run, q.id, recommendedValue(q));
        continue;
      }
      asked++;
      const remaining = estimateRemaining(bank, run);
      if (next.pulledForwardBy) p.log.step(pc.dim(`Asked now because ${bank.questions.get(next.pulledForwardBy)!.question.topic} depends on it:`));
      const text = await phraseQuestion(model, idea, q, phrased);
      const opts = [...q.options].sort((a, b) => Number(Boolean(b.recommended)) - Number(Boolean(a.recommended)));
      const v = await p.select<string>({
        message: `${pc.dim(`${asked} of ~${asked + remaining}`)}  ${text.prompt}`,
        options: [
          ...opts.map((o) => ({ value: o.value, label: `${text.labels.get(o.value) ?? o.label}${o.recommended ? pc.green(" (recommended)") : ""}`, hint: oneLine(o.consequence) + pc.dim(`  [${o.verifier}]`) })),
          { value: "__default", label: pc.dim(`Use the default (${q.default})`), hint: "the safe minimum" },
          { value: "__why", label: pc.dim("Why is this asked?"), hint: "show the reasoning, then ask again" },
          { value: "__domain", label: pc.dim("Accept recommended for the rest of this area") },
          { value: "__run", label: pc.dim("Accept recommended for everything else") },
        ],
      });
      exitIfCancelled(v);
      const choice = String(v);
      if (choice === "__why") {
        p.note(oneLine(q.why), q.topic);
        asked--;
        continue;
      }
      if (choice === "__default") answer(bank, run, q.id, q.default);
      else if (choice === "__domain") {
        acceptDomain = true;
        answer(bank, run, q.id, recommendedValue(q));
      } else if (choice === "__run") {
        acceptAllRun = acceptDomain = true;
        answer(bank, run, q.id, recommendedValue(q));
      } else answer(bank, run, q.id, choice);
    }
  }

  // 5. Resolve and review
  finalize(bank, run);
  if (!acceptAllRun && !replayOnly) await reviewDecisions(bank, run, model, idea, phrased);
  const plan = buildPlan(bank, run, agent.capabilities);
  const meta: RunMeta = { name, idea, depth, model: model.name, createdAt: new Date().toISOString().slice(0, 10) };

  const counts = { answered: 0, implied: 0, defaulted: 0, "not-applicable": 0 };
  for (const d of run.decisions.values()) counts[d.status]++;
  p.log.success(`${bank.questions.size} decisions: ${counts.answered} answered, ${counts.implied} implied, ${counts.defaulted} defaulted, ${counts["not-applicable"]} not applicable. ${plan.checks.size} checks, ${plan.hooks.length} hooks, ${plan.denies.length} denials.`);

  if (flags["dry-run"]) {
    p.note([...plan.files.keys()].sort().join("\n"), `Would write ${plan.files.size} files into ${targetDir}`);
    p.outro("Dry run. Nothing written.");
    return;
  }

  // 6, 7, 8. Scaffold and write
  const s = p.spinner();
  if (!flags["no-scaffold"]) {
    s.start("Running create-next-app");
    try {
      await runScaffold(plan.scaffold, targetDir, name, () => {});
      s.stop("Scaffolded with create-next-app");
    } catch (e) {
      s.stop("create-next-app failed");
      p.cancel(e instanceof Error ? e.message : String(e));
      process.exit(1);
    }
  } else {
    await mkdir(targetDir, { recursive: true });
  }
  s.start("Writing decisions, rules, checks and hooks");
  const result = await materialize(targetDir, bank, run, plan, meta, agent);
  s.stop(`Wrote ${result.written.length} files`);
  if (result.skippedMissingTemplates.length) p.log.warn(`${result.skippedMissingTemplates.length} templates are not in this version yet; listed in DECISIONS.md under "Not yet generated".`);

  // 9, 10. Install and verify
  if (!flags["no-install"]) {
    s.start("npm install");
    try {
      await npmInstall(targetDir);
      s.stop("Dependencies installed");
    } catch (e) {
      s.stop("npm install failed");
      p.log.error(e instanceof Error ? e.message.slice(-1500) : String(e));
    }
    s.start("Formatting");
    await formatProject(targetDir);
    s.stop("Formatted");
    s.start("npm run check on the fresh scaffold");
    const check = await runCheck(targetDir);
    s.stop(check.ok ? "All checks pass on the fresh scaffold" : "Some checks fail on the fresh scaffold");
    if (!check.ok) p.log.warn("That is a scaffold bug, not yours. Output:\n" + pc.dim(check.output.slice(-2000)));
  }

  // 11. Build prompt
  s.start("Writing BUILD_PROMPT.md");
  const decisionsMd = renderDecisionsMd(bank, run, plan, meta, agent.context);
  const rulesMd = agent.context.files(plan, "").get(words.rulesFile) ?? "";
  const fromModel = model.name !== "offline" ? await model.buildPrompt(idea, decisionsMd, rulesMd, words.rulesFile) : null;
  const body = fromModel ? fixedBuildPromptHeader(name, agent.context) + fromModel.replace(/^#\s[^\n]*\n/, "") : templatedBuildPrompt(name, idea, decisionSummary(bank, run), agent.context);
  await writeFile(join(targetDir, "BUILD_PROMPT.md"), body.trimEnd() + "\n");
  // Say where the prompt came from, judged by the result and not by whether a model was attached.
  s.stop("BUILD_PROMPT.md written" + (fromModel ? "" : pc.dim(model.name === "offline" ? " (templated; no model)" : " (templated; the model call failed)")));

  // 12. Hand off
  const handoff = agent.handoff.command(body, { build: flags.build });
  p.note([`cd ${name}`, "cat DECISIONS.md    # what was decided and why", "npm run check       # the gates", ...(handoff ? [handoff.description, "                    # start the agent with the build prompt" + (flags.build ? "" : " (plan mode; --build skips it)")] : [])].join("\n"), "Next");
  if (handoff && !flags.yes && !flags.answers && (await agent.available())) {
    const go = await p.confirm({ message: `Launch ${agent.handoff.label} in the project now with the build prompt${flags.build ? "" : ", in plan mode"}?`, initialValue: true });
    if (go === true) {
      p.outro(`Handing off to ${handoff.command}.`);
      const child = spawn(handoff.command, handoff.args, { cwd: targetDir, stdio: "inherit" });
      await new Promise((r) => child.on("close", r));
      return;
    }
  }
  p.outro(`Done. ${pc.dim("However many questions you answered, it decided.")}`);
}

// Prompt helpers
/** A cancelled prompt ends the run cleanly; nothing has been written at any prompt. */
function exitIfCancelled(v: unknown): asserts v is string | string[] | boolean {
  if (p.isCancel(v)) {
    p.cancel("Stopped. Nothing was written.");
    process.exit(0);
  }
}

/** A folder name from the idea: the first three words, lowercase, dashed. */
function folderNameFor(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").split("-").slice(0, 3).join("-") || "app";
}

/** Bank text is wrapped YAML; prompts want one line. */
function oneLine(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}

// Selection helpers: what the model said about each question
/** The hint beside a topic in the domain multiselect: the model's reason to ask or to skip. */
function selectionHint(q: Question, selection: SelectResult | null): string | undefined {
  if (!selection) return undefined;
  const a = selection.ask.find((x) => x.id === q.id);
  if (a) return (a.essential ? pc.yellow("essential: ") : "") + a.reason;
  const s = selection.skip.find((x) => x.id === q.id);
  return s ? pc.dim(`probably not: ${s.reason}`) : undefined;
}

/** Which topics start ticked: the model's selection narrowed by depth, or everything without a model. */
function preTickedTopics(domain: Domain, selection: SelectResult | null, depth: Depth): string[] {
  const all = domain.questions.map((q) => q.id);
  // Without a model nothing can say what is essential: quick means defaults for everything,
  // standard and thorough mean everything is ticked.
  if (!selection) return depth === "quick" ? [] : all;
  if (depth === "thorough") return all;
  const ask = new Set(selection.ask.filter((a) => depth === "standard" || a.essential).map((a) => a.id));
  return all.filter((id) => ask.has(id));
}

// Decisions helpers
/** One line per decision, for the templated build prompt. */
function decisionSummary(bank: Bank, run: RunState): string {
  const lines: string[] = [];
  for (const domain of bank.domains) for (const q of domain.questions) {
    const d = run.decisions.get(q.id);
    if (!d || d.status === "not-applicable") continue;
    const o = q.options.find((x) => x.value === d.value)!;
    lines.push(`- ${q.topic}: ${o.label} (${d.status}). ${oneLine(o.consequence)}`);
  }
  return lines.join("\n");
}

/** The question in the project's words when a model is attached, cached per question; the bank's wording otherwise. */
async function phraseQuestion(model: ModelAdapter, idea: string, q: Question, cache: Map<string, { prompt: string; labels: Map<string, string> }>) {
  const hit = cache.get(q.id);
  if (hit) return hit;
  let out = { prompt: q.prompt, labels: new Map<string, string>() };
  if (model.name !== "offline") {
    const r = await model.phrase(idea, q);
    if (r) out = { prompt: r.prompt, labels: new Map(r.options.map((o) => [o.value, o.label])) };
  }
  cache.set(q.id, out);
  return out;
}

// Review before anything is written
/** Show every decision, let the person change one at a time, re-finalize after each change. */
async function reviewDecisions(bank: Bank, run: RunState, model: ModelAdapter, idea: string, phrased: Map<string, { prompt: string; labels: Map<string, string> }>) {
  for (;;) {
    const rows: string[] = [];
    const index: string[] = [];
    for (const domain of bank.domains) for (const q of domain.questions) {
      const d = run.decisions.get(q.id)!;
      const status = d.status === "implied" ? pc.cyan(`implied by ${d.source}`) : d.status === "defaulted" ? pc.dim("defaulted") : d.status === "not-applicable" ? pc.dim("n/a") : pc.green("answered");
      rows.push(`${String(index.length + 1).padStart(2)}. ${q.topic.padEnd(18)} ${d.value.padEnd(16)} ${status}`);
      index.push(q.id);
    }
    p.note(rows.join("\n"), "Review");
    const ok = await p.confirm({ message: "Apply these decisions?", initialValue: true });
    exitIfCancelled(ok);
    if (ok === true) return;
    const which = await p.text({ message: "Number of the decision to change", validate: (s) => (/^\d+$/.test(s ?? "") && Number(s) >= 1 && Number(s) <= index.length ? undefined : `1 to ${index.length}`) });
    exitIfCancelled(which);
    const id = index[Number(which) - 1]!;
    const q = bank.questions.get(id)!.question;
    if (requiresState(bank, run, q) === "unmet") {
      p.log.warn(`${q.topic} is not applicable because ${q.requires!.question} is ${run.decisions.get(q.requires!.question)!.value}. Change that first.`);
      continue;
    }
    const text = await phraseQuestion(model, idea, q, phrased);
    const v = await p.select<string>({ message: text.prompt, options: q.options.map((o) => ({ value: o.value, label: `${text.labels.get(o.value) ?? o.label}${o.recommended ? pc.green(" (recommended)") : ""}`, hint: oneLine(o.consequence) })) });
    exitIfCancelled(v);
    // Re-answering: drop decisions this one implied earlier so they can be recomputed.
    for (const [k, d] of [...run.decisions]) if (d.status === "implied" && d.source === id) run.decisions.delete(k);
    for (const [k, d] of [...run.decisions]) if (d.status === "defaulted" || d.status === "not-applicable") run.decisions.delete(k);
    run.decisions.delete(id);
    answer(bank, run, id, String(v));
    finalize(bank, run);
  }
}

// Agent, model and personal defaults
/**
 * Auto-detect: the agents whose binary is installed. One means use it and say so; none means the
 * null agent (AGENTS.md, no hooks); several means ask, or with nobody to ask stop and name the flag.
 */
async function chooseAgent(): Promise<AgentAdapter> {
  const found = await detectAgents();
  if (found.length === 1) {
    const chosen = agentByName(found[0]!);
    p.log.info(pc.dim(`Found ${chosen.handoff.label}; the project is for it. --agent <name> picks another.`));
    return chosen;
  }
  if (found.length === 0) {
    p.log.info(pc.dim(`No coding agent found (${AGENT_NAMES.join(", ")}); writing AGENTS.md with no hooks. --agent <name> names one.`));
    return noAgent;
  }
  if (flags.yes || flags.answers || !process.stdin.isTTY) {
    p.cancel(`Several coding agents installed: ${found.join(", ")}. Say which: ${found.map((n) => `--agent ${n}`).join(" or ")}.`);
    process.exit(1);
  }
  const v = await p.select<string>({ message: "Which coding agent is this project for?", options: found.map((n) => ({ value: n, label: agentByName(n).handoff.label })) });
  exitIfCancelled(v);
  return agentByName(String(v));
}

/** The agent's own model transport when it can answer headless and is installed; offline otherwise. */
async function pickModel(agent: AgentAdapter, forceOffline: boolean): Promise<ModelAdapter> {
  if (forceOffline || !agent.capabilities.headless) return offlineAdapter;
  return (await agent.available()) ? agent.model() : offlineAdapter;
}

/** ~/.config/vibesmith/defaults.yaml (or the generator's own folder) may override `default` and `recommended` per question. */
async function applyPersonalDefaults(bank: Bank) {
  const candidates = [join(homedir(), ".config/vibesmith/defaults.yaml"), join(homedir(), `.config/${words.generator}/defaults.yaml`)];
  let text: string | null = null;
  for (const file of candidates) {
    try {
      text = await readFile(file, "utf8");
      break;
    } catch {
      /* next */
    }
  }
  if (text === null) return;
  try {
    const data = YAML.parse(text) as Record<string, { default?: string; recommended?: string }>;
    let n = 0;
    for (const [id, o] of Object.entries(data ?? {})) {
      const q = bank.questions.get(id)?.question;
      if (!q) continue;
      if (o.default && q.options.some((x) => x.value === o.default)) {
        q.default = o.default;
        n++;
      }
      if (o.recommended && q.options.some((x) => x.value === o.recommended)) {
        for (const x of q.options) x.recommended = x.value === o.recommended;
        n++;
      }
    }
    if (n) p.log.info(pc.dim(`Applied ${n} personal defaults from ~/.config/vibesmith/defaults.yaml`));
  } catch {
    /* unreadable file: ignored, the bank's own defaults stand */
  }
}

// Execution
main().catch((e) => {
  p.cancel(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
