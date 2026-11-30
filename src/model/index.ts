// Model adapter: the interface, the three prompts, the result normalizers and the offline adapter.
// The model does three things and only three: select which questions apply, phrase them in the
// project's words, and write the build prompt. It never chooses a file or a rule. Every adapter
// returns null on any failure; the engine falls back to generic text.

// Modules
import type { Bank, Question } from "../types.js";

// The interface
export interface SelectResult {
  ask: { id: string; reason: string; essential?: boolean }[];
  skip: { id: string; reason: string }[];
}

export interface PhraseResult {
  prompt: string;
  options: { value: string; label: string }[];
}

export interface ModelAdapter {
  readonly name: string;
  select(idea: string, bank: Bank): Promise<SelectResult | null>;
  phrase(idea: string, question: Question): Promise<PhraseResult | null>;
  buildPrompt(idea: string, decisionsMd: string, rulesMd: string): Promise<string | null>;
}

// The offline adapter: no model, every call declines
export const offlineAdapter: ModelAdapter = {
  name: "offline",
  async select() {
    return null;
  },
  async phrase() {
    return null;
  },
  async buildPrompt() {
    return null;
  },
};

// Normalizing what a model returns
/** Validate a select result against the bank: unknown ids dropped, ids missing from both lists count as ask. */
export function normalizeSelect(bank: Bank, raw: unknown): SelectResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<SelectResult>;
  const ask = Array.isArray(r.ask) ? r.ask.filter((x) => x && bank.questions.has(x.id)) : [];
  const skip = Array.isArray(r.skip) ? r.skip.filter((x) => x && bank.questions.has(x.id) && !ask.some((a) => a.id === x.id)) : [];
  const seen = new Set([...ask, ...skip].map((x) => x.id));
  for (const id of bank.questions.keys()) if (!seen.has(id)) ask.push({ id, reason: "not classified by the model" });
  return { ask: ask.map((a) => ({ id: a.id, reason: String(a.reason ?? ""), essential: Boolean(a.essential) })), skip: skip.map((s) => ({ id: s.id, reason: String(s.reason ?? "") })) };
}

/** A phrase result is valid only if it echoes every option value exactly once. */
export function normalizePhrase(question: Question, raw: unknown): PhraseResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<PhraseResult>;
  if (typeof r.prompt !== "string" || !r.prompt.trim() || !Array.isArray(r.options)) return null;
  const values = question.options.map((o) => o.value);
  const got = r.options.map((o) => o?.value);
  if (got.length !== values.length || values.some((v) => !got.includes(v))) return null;
  if (r.options.some((o) => typeof o.label !== "string" || !o.label.trim())) return null;
  return { prompt: r.prompt.trim(), options: values.map((v) => ({ value: v, label: r.options!.find((o) => o.value === v)!.label.trim() })) };
}

// Output schemas, for `--json-schema`
export const selectSchema = {
  type: "object",
  additionalProperties: false,
  required: ["ask", "skip"],
  properties: {
    ask: { type: "array", items: { type: "object", required: ["id", "reason"], properties: { id: { type: "string" }, reason: { type: "string" }, essential: { type: "boolean" } } } },
    skip: { type: "array", items: { type: "object", required: ["id", "reason"], properties: { id: { type: "string" }, reason: { type: "string" } } } },
  },
};

export const phraseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["prompt", "options"],
  properties: {
    prompt: { type: "string" },
    options: { type: "array", items: { type: "object", required: ["value", "label"], properties: { value: { type: "string" }, label: { type: "string" } } } },
  },
};

// The three prompts
/** Which questions matter for this idea, with a reason each; at most eight marked essential. */
export function selectPrompt(idea: string, bank: Bank): string {
  const rows = [...bank.questions.values()].map(({ question: q, domain }) => `- ${q.id} [${domain.title} / ${q.topic}]: ${q.prompt} (${q.why.trim().replace(/\s+/g, " ")})`);
  return [
    "You are helping a scaffolding tool decide which setup questions are worth asking an engineer about a new product.",
    `The product idea: "${idea}"`,
    "",
    "For each question below, decide whether it is relevant to this idea. Put relevant ones in `ask` and irrelevant ones in `skip`, each with a one-sentence reason in plain language.",
    "Mark `essential: true` on at most eight questions in `ask` that would be costly to get wrong for this idea. A tiny or playful idea should have most questions in `skip`.",
    "Every id must appear exactly once across the two lists. Do not invent ids.",
    "",
    "Questions:",
    ...rows,
    "",
    'Respond with a single JSON object: {"ask":[{"id":"...","reason":"...","essential":true}],"skip":[{"id":"...","reason":"..."}]}',
  ].join("\n");
}

/** One question reworded in the product's vocabulary; values untouched. */
export function phrasePrompt(idea: string, q: Question): string {
  return [
    "You are rewording one setup question so it uses the vocabulary of a specific product. Do not change its meaning, do not add or remove options, do not change option values.",
    `The product idea: "${idea}"`,
    `Guidance for this question: ${q.phrase_hint.trim().replace(/\s+/g, " ")}`,
    "",
    `Question: ${q.prompt}`,
    "Options:",
    ...q.options.map((o) => `- value "${o.value}": ${o.label}`),
    "",
    'Respond with a single JSON object: {"prompt":"...","options":[{"value":"<same value>","label":"<reworded label>"}]} containing every value exactly once.',
  ].join("\n");
}

/** The build prompt for the coding agent, written from the decision log and the rules file. */
export function buildPromptPrompt(idea: string, decisionsMd: string, rulesMd: string): string {
  return [
    "Write the build prompt a coding agent will receive to build the first version (MVP) of a product. The scaffold already exists.",
    `The product idea: "${idea}"`,
    "",
    "Write in Markdown with these sections: Goal (two sentences), What exists already (summarise the decisions below), Build this first (an ordered list of 5 to 9 concrete steps for the MVP, each verifiable), Do not (a short list of things the decisions rule out), Done when (how the agent knows it is finished, referring to `npm run check`).",
    "Be concrete about this product. Never contradict a decision. Do not restate the rules file; refer to it.",
    "",
    "DECISIONS.md:",
    decisionsMd,
    "",
    "CLAUDE.md:",
    rulesMd,
    "",
    "Respond with the Markdown only.",
  ].join("\n");
}

// The build prompt without a model
/** The header every build prompt starts with, model-written or templated. */
export function fixedBuildPromptHeader(name: string): string {
  return [
    `# Build prompt for ${name}`,
    "",
    "Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions",
    "that were made deliberately. If a step below seems to require deviating from one, stop and ask",
    "(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in",
    "`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.",
    "",
  ].join("\n");
}

/** The whole build prompt when no model wrote one: generic steps around the decision summary. */
export function templatedBuildPrompt(name: string, idea: string, decisionsSummary: string): string {
  return [
    fixedBuildPromptHeader(name),
    "## Goal",
    "",
    `Build the first usable version of: ${idea}.`,
    "",
    "## What exists already",
    "",
    decisionsSummary,
    "",
    "## Build this first",
    "",
    "1. Define the core data model for the idea in `db/schema/` and generate a migration.",
    "2. Build the main screen the idea needs, using the existing layout and components.",
    "3. Add the primary create and read flows as server actions, with authorization and audit calls where the rules require them.",
    "4. Add tests for each flow under `tests/`, following the patterns the scaffold installed.",
    "5. Make `npm run check` pass.",
    "",
    "## Do not",
    "",
    "- Add dependencies, change rendering mode, auth, tenancy or billing without revisiting `DECISIONS.md`.",
    "- Weaken or skip a check or hook to make something pass.",
    "",
    "## Done when",
    "",
    "The main flow works end to end in the browser, every rule in `CLAUDE.md` is respected, and `npm run check` is green.",
    "",
  ].join("\n");
}
