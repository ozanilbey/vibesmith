// Adapters: the five interfaces through which the engine reaches a coding agent, and nothing else.
// A model adapter asks the model; an enforcement adapter writes hooks and denials; a context writer
// writes the rules files; a hand-off launches the agent; a capability row says what the agent can
// enforce, so the engine can degrade the bank honestly (docs/roadmap-core.md, phase 1). Everything
// outside src/adapters/ imports only this file and none.ts.

// Modules
import type { Plan, PlannedHook } from "../apply.js";
import type { TemplateVars } from "../templates.js";
import type { Bank, Question } from "../types.js";

// The capability row
export interface Capabilities {
  /** Can refuse a tool call before it runs (a PreToolUse-style hook that exits non-zero). */
  blockToolCall: boolean;
  /** Can deny a permission statically, in a settings file, without running anything. */
  denyPermission: boolean;
  /** Runs a hook when the agent is about to stop, so a failing check can keep the turn going. */
  stopHook: boolean;
  /** Can be called headless with structured output, so it can serve as the model adapter. */
  headless: boolean;
}

export const ALL_CAPABILITIES: Capabilities = { blockToolCall: true, denyPermission: true, stopHook: true, headless: true };
export const NO_CAPABILITIES: Capabilities = { blockToolCall: false, denyPermission: false, stopHook: false, headless: false };

// The model: select, phrase, build prompt
export interface SelectResult {
  ask: { id: string; reason: string; essential?: boolean }[];
  skip: { id: string; reason: string }[];
}

export interface PhraseResult {
  prompt: string;
  options: { value: string; label: string }[];
}

/** The model does three things and only three. It never chooses a file or a rule. Every call returns null on failure. */
export interface ModelAdapter {
  readonly name: string;
  select(idea: string, bank: Bank): Promise<SelectResult | null>;
  phrase(idea: string, question: Question): Promise<PhraseResult | null>;
  buildPrompt(idea: string, decisionsMd: string, rulesMd: string, rulesFile: string): Promise<string | null>;
}

// Enforcement: where hooks and denials land
export interface EnforcementAdapter {
  /** Where a hook script lands, relative to the project root; null when the agent has no hooks. */
  hookScriptPath(script: string): string | null;
  /** JSON files to merge-write (path -> patch) from the plan's hooks and permission denials. */
  settingsMerges(hooks: PlannedHook[], denies: string[]): Map<string, Record<string, unknown>>;
  /** Files the agent needs beside the hook scripts (a shim, a rules file); path -> content. */
  files?(hooks: PlannedHook[], denies: string[], vars: TemplateVars): Promise<Map<string, { content: string; executable?: boolean }>>;
}

// Words: the names the bank and the templates leave as {{placeholders}} and the adapter fills
export interface AgentWords {
  /** The agent as a person names it: "Claude Code". */
  agent: string;
  /** The command that generated the project: "create-claude-app". */
  generator: string;
  /** The npm package that command comes from: "@vibesmith/claude". */
  package: string;
  /** The context file the agent loads on every session and the build prompt names first. Must be a key of files(). */
  rulesFile: string;
  /** Where skills (SKILL.md folders) live, relative to the project root. */
  skillsDir: string;
  /** The file that carries hooks and denials; the hooks protect it. */
  settingsFile: string;
  /** Where hook scripts live, relative to the project root. */
  hooksDir: string;
}

// Context: which files carry the rules and how the agent is told to change a decision
export interface ContextWriter {
  readonly words: AgentWords;
  /** Entries for .prettierignore that belong to the agent's own files. */
  readonly ignore: string[];
  /** How a decision is changed, as a phrase that completes "Change a decision with ...". */
  readonly revisitHint: string;
  /** One sentence for the build prompt on what refuses deviations outright; null when nothing does. */
  readonly enforcementNote: string | null;
  /** Context files to write (path -> content). `scaffoldAgentsMd` is the scaffold's own AGENTS.md, if any. */
  files(plan: Plan, scaffoldAgentsMd: string): Map<string, string>;
}

// Hand-off: starting the agent in the finished project
export interface HandOff {
  /** The agent as a person names it: "Claude Code". */
  readonly label: string;
  /** The command that starts the agent with the build prompt; null when there is none. */
  command(prompt: string, opts: { build: boolean }): { command: string; args: string[]; description: string } | null;
}

// The adapter: one per agent
export interface AgentAdapter {
  /** The adapter's own name, as DECISIONS.md records it: "claude-code". */
  readonly name: string;
  readonly capabilities: Capabilities;
  readonly enforcement: EnforcementAdapter;
  readonly context: ContextWriter;
  readonly handoff: HandOff;
  /** The model transport for select, phrase and build prompt; the offline adapter when there is none. */
  model(): ModelAdapter;
  /** Whether the agent binary is installed and answers. */
  available(): Promise<boolean>;
}
