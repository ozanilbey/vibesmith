// The run's state machine. Pure functions over RunState; no I/O, no prompts.
// Rules (docs/flow.md step 4):
//   - only selected (ticked) questions are asked, in domain order then bank order;
//   - a question whose `requires` target is unanswered pulls that target forward;
//   - a question whose `requires` is unmet is not applicable;
//   - an answer's `implies` sets unanswered questions (status implied) and records a conflict
//     when the target was already answered differently, unless the implication `accepts` that
//     value; implications chain; an implication into a question whose `requires` is unmet is
//     skipped, and an implied decision whose gate a later answer rules out becomes not
//     applicable (with what it implied in turn);
//   - an answer to a question whose `requires` is unmet is recorded as not applicable (only
//     replay can get there; the ask loop never offers such a question);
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

/** Record an explicit answer and cascade its implications. An answer whose `requires` is unmet is recorded as not applicable instead. */
export function answer(bank: Bank, run: RunState, id: string, value: string): void {
  const entry = bank.questions.get(id);
  if (!entry) throw new Error(`unknown question ${id}`);
  const option = entry.question.options.find((o) => o.value === value);
  if (!option) throw new Error(`${id} has no option ${value}`);
  if (requiresState(bank, run, entry.question) === "unmet") {
    run.decisions.set(id, { id, value: entry.question.default, status: "not-applicable" });
    return;
  }
  run.decisions.set(id, { id, value, status: "answered" });
  cascade(bank, run, id, value);
  retireUngatedImplications(bank, run);
}

/**
 * Replay recorded answers (a decisions.json, or the revisit skill's edited copy) in dependency
 * order rather than file order: a question whose `requires` target is in the file but not yet
 * decided waits for it, so an answer the target rules out becomes not applicable instead of
 * being recorded as answered. A question whose target is not in the file at all gets its gate
 * settled first, the way the interactive run pulls a gate forward: with `fill` (the recommended
 * answer under --yes) the target is answered with it; without, it takes its default, as finalize
 * would. Entries whose gate is already decided go first, so an entry that implies a missing gate
 * is applied before the entry that needs it; among the rest, the shallowest gate chain goes first.
 * Unknown ids are ignored. Questions missing from the file are left for finalize, which defaults
 * them. An entry for a question an earlier entry implied is recorded as answered; if it disagrees
 * it wins and the conflict is recorded.
 */
export function replay(bank: Bank, run: RunState, answers: { id: string; value: string }[], fill?: (q: Question) => string): void {
  const pending = answers.filter((a) => bank.questions.has(a.id));
  const inFile = new Set(pending.map((a) => a.id));
  const gateOf = (id: string): string | undefined => bank.questions.get(id)!.question.requires?.question;
  const depth = (id: string, n = 0): number => {
    const g = gateOf(id);
    return g ? depth(g, n + 1) : n;
  };
  while (pending.length) {
    const settled = pending.filter((a) => {
      const g = gateOf(a.id);
      return !g || run.decisions.has(g);
    });
    const unsettled = pending.filter((a) => {
      const g = gateOf(a.id);
      return g && !run.decisions.has(g) && !inFile.has(g);
    });
    unsettled.sort((x, y) => depth(x.id) - depth(y.id));
    let batch: { id: string; value: string }[];
    if (settled.length) batch = settled;
    else if (unsettled.length) {
      batch = [unsettled[0]!];
      settleGate(bank, run, bank.questions.get(unsettled[0]!.id)!.question, fill);
    } else {
      // Every remaining entry waits for a gate that is in the file: a cycle in `requires`, which
      // the validator forbids; answer in file order then.
      batch = [pending[0]!];
    }
    for (const a of batch) {
      pending.splice(pending.indexOf(a), 1);
      const existing = run.decisions.get(a.id);
      if (!existing) {
        answer(bank, run, a.id, a.value);
        continue;
      }
      // Already decided by an earlier entry's implication: the person's explicit answer is the
      // record. If it disagrees, it wins and the conflict is written down, as interactively.
      if (existing.status !== "implied") continue;
      if (existing.value !== a.value) run.conflicts.push({ question: a.id, kept: a.value, rejected: existing.value, from: existing.source ?? "" });
      run.decisions.set(a.id, { id: a.id, value: a.value, status: "answered" });
      if (existing.value !== a.value) cascade(bank, run, a.id, a.value);
      retireUngatedImplications(bank, run);
    }
  }
}

/** Decide an undecided gate (and its own gate first) the way the run would have: filled, or defaulted. */
function settleGate(bank: Bank, run: RunState, q: Question, fill?: (q: Question) => string): void {
  const gate = q.requires?.question;
  if (!gate || run.decisions.has(gate)) return;
  const target = bank.questions.get(gate)!.question;
  settleGate(bank, run, target, fill);
  if (fill) answer(bank, run, gate, fill(target));
  else decideDefault(bank, run, target);
}

function cascade(bank: Bank, run: RunState, id: string, value: string): void {
  const option = bank.questions.get(id)!.question.options.find((o) => o.value === value)!;
  for (const imp of option.implies ?? []) {
    const existing = run.decisions.get(imp.question);
    if (existing) {
      const satisfied = existing.value === imp.value || (imp.accepts ?? []).includes(existing.value);
      if (!satisfied) run.conflicts.push({ question: imp.question, kept: existing.value, rejected: imp.value, from: id });
      continue;
    }
    // A gate already ruled out wins over the implication; finalize records the target as not applicable.
    if (requiresState(bank, run, bank.questions.get(imp.question)!.question) === "unmet") continue;
    run.decisions.set(imp.question, { id: imp.question, value: imp.value, status: "implied", source: id });
    cascade(bank, run, imp.question, imp.value);
  }
}

/**
 * Implied decisions whose `requires` a later answer ruled out become not applicable, as they
 * would have if the gate had been decided first; so does whatever they implied in turn. Runs
 * until nothing changes because retiring one can retire its dependants.
 */
function retireUngatedImplications(bank: Bank, run: RunState): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const d of run.decisions.values()) {
      if (d.status !== "implied") continue;
      const q = bank.questions.get(d.id)!.question;
      const sourceRetired = d.source !== undefined && run.decisions.get(d.source)?.status === "not-applicable";
      if (requiresState(bank, run, q) === "unmet" || sourceRetired) {
        run.decisions.set(d.id, { id: d.id, value: q.default, status: "not-applicable" });
        changed = true;
      }
    }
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
