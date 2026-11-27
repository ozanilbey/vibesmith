import { describe, expect, it } from "vitest";
import { loadBank } from "../src/bank.js";
import { answer, createRun, finalize, nextQuestion, replay, selectAll, selectDomain, skipDomain } from "../src/resolve.js";

const bank = await loadBank();

describe("gates and selection", () => {
  it("asks nothing when nothing is selected", () => {
    const run = createRun(bank);
    expect(nextQuestion(bank, run)).toBeNull();
  });

  it("asks selected questions in domain order, product management first", () => {
    const run = createRun(bank);
    selectDomain(bank, run, "product-management", ["pm.analytics"]);
    selectDomain(bank, run, "design", ["ds.theming"]);
    const first = nextQuestion(bank, run);
    expect(first?.id).toBe("pm.analytics");
  });

  it("a skipped domain contributes nothing to the ask list", () => {
    const run = createRun(bank);
    skipDomain(bank, run, "product-management");
    selectDomain(bank, run, "design", ["ds.theming"]);
    expect(nextQuestion(bank, run)?.id).toBe("ds.theming");
  });
});

describe("requires pulls forward", () => {
  it("asks pe.auth before pm.pricing because pricing requires accounts", () => {
    const run = createRun(bank);
    selectDomain(bank, run, "product-management", ["pm.pricing"]);
    const q = nextQuestion(bank, run);
    expect(q?.id).toBe("pe.auth");
    expect(q?.pulledForwardBy).toBe("pm.pricing");
  });

  it("marks pm.pricing not applicable when pe.auth is none", () => {
    const run = createRun(bank);
    selectDomain(bank, run, "product-management", ["pm.pricing"]);
    answer(bank, run, "pe.auth", "none");
    expect(nextQuestion(bank, run)).toBeNull();
    const final = finalize(bank, run);
    expect(final.decisions.get("pm.pricing")?.status).toBe("not-applicable");
  });

  it("asks pm.pricing once pe.auth is satisfied", () => {
    const run = createRun(bank);
    selectDomain(bank, run, "product-management", ["pm.pricing"]);
    answer(bank, run, "pe.auth", "email-password");
    expect(nextQuestion(bank, run)?.id).toBe("pm.pricing");
  });
});

describe("implies", () => {
  it("seat pricing implies teams, recorded with its source", () => {
    const run = createRun(bank);
    selectDomain(bank, run, "product-management", ["pm.pricing"]);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pm.pricing", "seat");
    const teams = run.decisions.get("pe.tenancy");
    expect(teams).toMatchObject({ value: "teams", status: "implied", source: "pm.pricing" });
  });

  it("an implied question is not asked again even if selected", () => {
    const run = createRun(bank);
    selectDomain(bank, run, "product-management", ["pm.pricing"]);
    selectDomain(bank, run, "product-engineering", ["pe.tenancy"]);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pm.pricing", "seat");
    expect(nextQuestion(bank, run)).toBeNull();
  });

  it("an explicit earlier answer wins over a later implication and the conflict is recorded", () => {
    const run = createRun(bank);
    selectDomain(bank, run, "product-management", ["pm.pricing"]);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pe.tenancy", "single");
    answer(bank, run, "pm.pricing", "seat");
    expect(run.decisions.get("pe.tenancy")?.value).toBe("single");
    expect(run.conflicts).toEqual([{ question: "pe.tenancy", kept: "single", rejected: "teams", from: "pm.pricing" }]);
  });

  it("an earlier answer the implication accepts is kept without a conflict (F7)", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "ad.roles", "permissions"); // stronger than roles
    answer(bank, run, "pe.tenancy", "teams"); // implies ad.roles=roles, accepts permissions
    expect(run.decisions.get("ad.roles")).toMatchObject({ value: "permissions", status: "answered" });
    expect(run.conflicts).toEqual([]);
    const run2 = createRun(bank);
    selectAll(bank, run2);
    answer(bank, run2, "ad.roles", "admin-flag"); // weaker: still a conflict
    answer(bank, run2, "pe.tenancy", "teams");
    expect(run2.conflicts).toEqual([{ question: "ad.roles", kept: "admin-flag", rejected: "roles", from: "pe.tenancy" }]);
  });

  it("implications chain: teams implies roles", () => {
    const run = createRun(bank);
    selectDomain(bank, run, "product-engineering", ["pe.tenancy"]);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pe.tenancy", "teams");
    expect(run.decisions.get("ad.roles")).toMatchObject({ value: "roles", status: "implied" });
  });
});

describe("replay (F9)", () => {
  it("an answer to a question its gate rules out is recorded as not applicable, whatever the file order", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    replay(bank, run, [
      { id: "pm.pricing", value: "seat" }, // requires pe.auth in accounts; listed first
      { id: "pe.auth", value: "none" },
      { id: "pe.database", value: "sqlite" },
    ]);
    expect(run.decisions.get("pm.pricing")?.status).toBe("not-applicable");
    expect(run.decisions.get("pe.tenancy")).toBeUndefined(); // seat never implied teams
    expect(run.decisions.get("pe.database")).toMatchObject({ value: "sqlite", status: "answered" });
    expect(run.decisions.get("do.hosting")).toMatchObject({ value: "none", status: "implied" });
  });

  it("an explicit answer in the file to a question an earlier answer implied is recorded as answered", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    replay(bank, run, [
      { id: "pm.signup", value: "invite" }, // implies ad.admin-ui=builtin
      { id: "ad.admin-ui", value: "builtin" }, // agrees: answered, not implied
    ]);
    expect(run.decisions.get("ad.admin-ui")).toEqual({ id: "ad.admin-ui", value: "builtin", status: "answered" });
    expect(run.conflicts).toEqual([]);
  });

  it("an explicit answer in the file that disagrees with an implication wins and records the conflict", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    replay(bank, run, [
      { id: "pe.tenancy", value: "teams" }, // implies ad.roles=roles
      { id: "ad.roles", value: "admin-flag" },
    ]);
    expect(run.decisions.get("ad.roles")).toMatchObject({ value: "admin-flag", status: "answered" });
    expect(run.conflicts).toEqual([{ question: "ad.roles", kept: "admin-flag", rejected: "roles", from: "pe.tenancy" }]);
  });

  it("answer() itself refuses to record an answer whose requires is unmet", () => {
    const run = createRun(bank);
    answer(bank, run, "pe.auth", "none");
    answer(bank, run, "pm.pricing", "seat");
    expect(run.decisions.get("pm.pricing")?.status).toBe("not-applicable");
    expect(run.conflicts).toEqual([]);
  });
});

describe("finalize", () => {
  it("defaults every unanswered question and marks requires-unmet ones not applicable", () => {
    const run = createRun(bank);
    const final = finalize(bank, run);
    expect(final.decisions.size).toBe(bank.questions.size);
    expect(final.decisions.get("pe.auth")).toMatchObject({ value: "email-password", status: "defaulted" });
    expect(final.decisions.get("pm.pricing")).toMatchObject({ value: "free", status: "defaulted" });
    // ad.impersonation requires admin-ui builtin; default admin-ui is none
    expect(final.decisions.get("ad.impersonation")?.status).toBe("not-applicable");
  });

  it("defaults do not imply", () => {
    const run = createRun(bank);
    const final = finalize(bank, run);
    // default pe.tenancy is single; even if it were teams, defaults must not cascade
    for (const d of final.decisions.values()) expect(d.status).not.toBe("implied");
  });

  it("selectAll ticks every question", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    expect(run.selected.size).toBe(bank.questions.size);
  });

  it("estimates remaining questions and shrinks as implications fire", async () => {
    const { estimateRemaining } = await import("../src/resolve.js");
    const run = createRun(bank);
    selectAll(bank, run);
    const before = estimateRemaining(bank, run);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pm.pricing", "seat"); // implies pe.tenancy, which implies ad.roles
    const after = estimateRemaining(bank, run);
    expect(after).toBeLessThan(before - 2);
  });
});
