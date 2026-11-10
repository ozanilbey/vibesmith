// The run's state machine. Pure functions over RunState; no I/O, no prompts.
// Rules (docs/flow.md step 4):
//   - only selected (ticked) questions are asked, in domain order then bank order;
//   - a question whose `requires` target is unanswered pulls that target forward;
//   - a question whose `requires` is unmet is not applicable;
//   - an answer's `implies` sets unanswered questions (status implied) and records a conflict
//     when the target was already answered differently; implications chain;
//   - finalize gives every remaining question its default (status defaulted) or not-applicable.
import type { Bank, Decision, Question, RunState } from "./types.js";

export function createRun(_bank: Bank): RunState {
  return {
    selected: new Set(),
    skippedDomains: new Set(),
    decisions: new Map(),
    conflicts: [],
    pulledForward: new Map(),
  };
}

export function selectDomain(bank: Bank, run: RunState, domain: string, ids: string[]): void {
  run.skippedDomains.delete(domain);
  for (const id of ids) {
    const entry = bank.questions.get(id);
    if (!entry || entry.domain.domain !== domain) throw new Error(`${id} is not a question of ${domain}`);
    run.selected.add(id);
  }
}

export function skipDomain(bank: Bank, run: RunState, domain: string): void {
  run.skippedDomains.add(domain);
  for (const { question, domain: d } of bank.questions.values()) if (d.domain === domain) run.selected.delete(question.id);
}

export function selectAll(bank: Bank, run: RunState): void {
  for (const id of bank.questions.keys()) run.selected.add(id);
  run.skippedDomains.clear();
}

export type RequiresState = "met" | "unmet" | "pending";

export function requiresState(bank: Bank, run: RunState, q: Question): RequiresState {
  if (!q.requires) return "met";
  const target = run.decisions.get(q.requires.question);
  if (!target) return "pending";
  return q.requires.in.includes(target.value) ? "met" : "unmet";
}

export interface NextQuestion {
  id: string;
  question: Question;
  /** Set when this question is asked earlier than its domain because another needs it. */
  pulledForwardBy?: string;
}

/** The next question to ask, or null when nothing selected remains askable. */
export function nextQuestion(bank: Bank, run: RunState): NextQuestion | null {
  for (const domain of bank.domains) {
    for (const question of domain.questions) {
      if (!run.selected.has(question.id)) continue;
      if (run.decisions.has(question.id)) continue;
      const state = requiresState(bank, run, question);
      if (state === "unmet") continue; // finalize will mark it not applicable
      if (state === "pending") {
        const targetId = question.requires!.question;
        const target = bank.questions.get(targetId)!.question;
        // The target may itself have a pending requirement; recurse one level at a time.
        const targetState = requiresState(bank, run, target);
        if (targetState === "unmet") continue;
        if (targetState === "pending") {
          run.pulledForward.set(target.requires!.question, targetId);
          return { id: target.requires!.question, question: bank.questions.get(target.requires!.question)!.question, pulledForwardBy: targetId };
        }
        run.pulledForward.set(targetId, question.id);
        return { id: targetId, question: target, pulledForwardBy: question.id };
      }
      return { id: question.id, question };
    }
  }
  return null;
}

/** Record an explicit answer and cascade its implications. */
export function answer(bank: Bank, run: RunState, id: string, value: string): void {
  const entry = bank.questions.get(id);
  if (!entry) throw new Error(`unknown question ${id}`);
  const option = entry.question.options.find((o) => o.value === value);
  if (!option) throw new Error(`${id} has no option ${value}`);
  run.decisions.set(id, { id, value, status: "answered" });
  cascade(bank, run, id, value);
}

function cascade(bank: Bank, run: RunState, id: string, value: string): void {
  const option = bank.questions.get(id)!.question.options.find((o) => o.value === value)!;
  for (const imp of option.implies ?? []) {
    const existing = run.decisions.get(imp.question);
    if (existing) {
      if (existing.value !== imp.value) run.conflicts.push({ question: imp.question, kept: existing.value, rejected: imp.value, from: id });
      continue;
    }
    run.decisions.set(imp.question, { id: imp.question, value: imp.value, status: "implied", source: id });
    cascade(bank, run, imp.question, imp.value);
  }
}

/** Fill every undecided question: default, or not applicable when its requires is unmet. Defaults never imply. */
export function finalize(bank: Bank, run: RunState): RunState {
  // Iterate in domain order so a requires target is decided before its dependants.
  for (const domain of bank.domains) {
    for (const question of domain.questions) {
      if (run.decisions.has(question.id)) continue;
      decideDefault(bank, run, question);
    }
  }
  return run;
}

function decideDefault(bank: Bank, run: RunState, question: Question): Decision {
  const existing = run.decisions.get(question.id);
  if (existing) return existing;
  if (question.requires) {
    const target = bank.questions.get(question.requires.question)!.question;
    const targetDecision = decideDefault(bank, run, target);
    if (!question.requires.in.includes(targetDecision.value)) {
      const d: Decision = { id: question.id, value: question.default, status: "not-applicable" };
      run.decisions.set(question.id, d);
      return d;
    }
  }
  const d: Decision = { id: question.id, value: question.default, status: "defaulted" };
  run.decisions.set(question.id, d);
  return d;
}

/** How many questions are still likely to be asked. Shrinks as implications fire. */
export function estimateRemaining(bank: Bank, run: RunState): number {
  let n = 0;
  for (const id of run.selected) {
    if (run.decisions.has(id)) continue;
    const q = bank.questions.get(id)!.question;
    if (requiresState(bank, run, q) === "unmet") continue;
    n++;
  }
  // Pending requires targets that are not themselves selected will be asked too.
  const extra = new Set<string>();
  for (const id of run.selected) {
    if (run.decisions.has(id)) continue;
    const q = bank.questions.get(id)!.question;
    if (q.requires && !run.decisions.has(q.requires.question) && !run.selected.has(q.requires.question)) extra.add(q.requires.question);
  }
  return n + extra.size;
}

/** Decisions in bank order, for review screens and DECISIONS.md. */
export function orderedDecisions(bank: Bank, run: RunState): Decision[] {
  const out: Decision[] = [];
  for (const domain of bank.domains) for (const q of domain.questions) {
    const d = run.decisions.get(q.id);
    if (d) out.push(d);
  }
  return out;
}
