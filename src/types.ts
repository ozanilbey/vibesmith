// Types: the question bank (mirroring schema/domain.schema.json) and a run through it. Every
// other engine file imports from here and nothing is imported into it.

// The bank: what an option does
export type Verifier = "blocked" | "gate" | "advisory";
export type Stage = "ci" | "precommit" | "both";
export type HookEvent = "PreToolUse" | "PostToolUse" | "Stop" | "SessionStart" | "UserPromptSubmit";

export type Action =
  | { type: "write_file"; path: string; template: string }
  | { type: "merge_json"; path: string; value: Record<string, unknown> }
  | { type: "add_dependency"; packages: string[]; dev?: boolean }
  | { type: "add_script"; name: string; command: string }
  | { type: "add_rule"; text: string }
  | { type: "add_check"; name: string; command: string; stage: Stage; slow?: boolean }
  | { type: "add_env"; name: string; example: string; secret: boolean }
  | { type: "record_note"; text: string }
  | { type: "add_hook"; event: HookEvent; matcher: string; script: string; blocks: boolean }
  | { type: "deny_permission"; rule: string };

// The bank: questions and their options
export interface Implication {
  question: string;
  /** Set on the target when it is still undecided. */
  value: string;
  /** Other values of the target that satisfy this implication: no conflict when one is already answered. */
  accepts?: string[];
}

export interface Option {
  value: string;
  label: string;
  recommended?: boolean;
  consequence: string;
  verifier: Verifier;
  implies?: Implication[];
  /** Regular expressions over other options' actions this answer vetoes; see docs/schema.md. */
  suppress?: { checks?: string; files?: string; packages?: string; why: string };
  actions: Action[];
}

export interface Question {
  id: string;
  topic: string;
  prompt: string;
  why: string;
  phrase_hint: string;
  requires?: { question: string; in: string[] };
  default: string;
  options: Option[];
}

// The bank: what a domain carries besides questions
export interface Check {
  name: string;
  command: string;
  stage: Stage;
  /** Needs a browser, a container runtime or the network: in `npm run check` and CI, not in `check:fast` or the Stop hook. */
  slow?: boolean;
}

export interface EnvVar {
  name: string;
  example: string;
  secret: boolean;
}

export interface Domain {
  domain: string;
  title: string;
  order: number;
  description?: string;
  gate?: { id: string; prompt: string; skip_note: string };
  rules?: string[];
  checks?: Check[];
  env?: EnvVar[];
  dependencies?: { packages: string[]; dev?: boolean }[];
  files?: Extract<Action, { type: "write_file" }>[];
  hooks?: Extract<Action, { type: "add_hook" }>[];
  denies?: Extract<Action, { type: "deny_permission" }>[];
  scaffold?: { command: string; why: string }[];
  questions: Question[];
}

export interface Bank {
  domains: Domain[]; // in order, base first
  questions: Map<string, { question: Question; domain: Domain }>;
}

// A run
export type DecisionStatus = "answered" | "implied" | "defaulted" | "not-applicable";

export interface Decision {
  id: string;
  value: string;
  status: DecisionStatus;
  /** For implied: the question id whose answer implied this. */
  source?: string;
}

export interface Conflict {
  question: string;
  kept: string;
  rejected: string;
  from: string; // the implying question id
}

export type Depth = "quick" | "standard" | "thorough";

export interface RunState {
  /** Question ids the engineer ticked (or that the depth preset ticked). */
  selected: Set<string>;
  /** Domains the engineer skipped entirely. */
  skippedDomains: Set<string>;
  decisions: Map<string, Decision>;
  conflicts: Conflict[];
  /** Questions pulled forward because a selected question required them. */
  pulledForward: Map<string, string>; // id -> the requiring question id
}
