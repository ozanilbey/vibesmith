// Tests: the resolver. Selection, requires, implications and conflicts, replay, finalize, over
// the real bank.

// Modules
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

describe("audience (F5, F6)", () => {
  it("just me implies no sign-in and nothing to index, which makes the account questions not applicable", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pm.audience", "me");
    expect(run.decisions.get("pe.auth")).toMatchObject({ value: "none", status: "implied", source: "pm.audience" });
    expect(run.decisions.get("pe.rendering")).toMatchObject({ value: "spa", status: "implied", source: "pm.audience" });
    finalize(bank, run);
    for (const id of ["pm.pricing", "pm.signup", "pm.privacy", "pe.tenancy", "ad.roles", "ad.audit"]) expect(run.decisions.get(id)?.status, id).toBe("not-applicable");
    expect(run.conflicts).toEqual([]);
  });

  it("my team implies an internal tool: nobody pays, invite-only signup, one shared workspace, nothing indexed", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pm.audience", "team");
    expect(run.decisions.get("pm.pricing")).toMatchObject({ value: "internal", status: "implied", source: "pm.audience" });
    expect(run.decisions.get("pm.signup")).toMatchObject({ value: "invite", status: "implied" });
    expect(run.decisions.get("pe.tenancy")).toMatchObject({ value: "shared", status: "implied" });
    expect(run.decisions.get("pe.rendering")).toMatchObject({ value: "spa", status: "implied" });
    expect(run.decisions.get("ad.admin-ui")).toMatchObject({ value: "builtin", status: "implied", source: "pm.signup" }); // chained
    expect(run.decisions.has("pe.auth")).toBe(false); // still asked: email and password or magic links
    finalize(bank, run);
    expect(run.decisions.get("pe.auth")).toMatchObject({ value: "email-password", status: "defaulted" });
    expect(run.decisions.get("pm.trial")?.status).toBe("not-applicable");
  });

  it("an implied decision whose gate is ruled out later becomes not applicable", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pm.audience", "team");
    answer(bank, run, "pe.auth", "none"); // an internal tool on a private network with no login
    for (const id of ["pm.pricing", "pm.signup", "pe.tenancy", "ad.admin-ui"]) expect(run.decisions.get(id)?.status, id).toBe("not-applicable");
    expect(run.decisions.get("pe.rendering")).toMatchObject({ value: "spa", status: "implied" }); // no gate, stays
    expect(run.conflicts).toEqual([]);
  });

  it("an implication into a question whose gate is already unmet is skipped, not recorded", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pe.auth", "none");
    answer(bank, run, "pm.audience", "team");
    expect(run.decisions.get("pm.pricing")?.status ?? "undecided").not.toBe("implied");
    expect(run.decisions.get("pe.tenancy")?.status ?? "undecided").not.toBe("implied");
    finalize(bank, run);
    expect(run.decisions.get("pm.pricing")?.status).toBe("not-applicable");
    expect(run.conflicts).toEqual([]);
  });

  it("customers or the public is the default and implies nothing", () => {
    const run = finalize(bank, createRun(bank));
    expect(run.decisions.get("pm.audience")).toMatchObject({ value: "public", status: "defaulted" });
    expect(run.decisions.get("pe.auth")).toMatchObject({ value: "email-password", status: "defaulted" });
    expect(run.decisions.get("pe.tenancy")).toMatchObject({ value: "single", status: "defaulted" });
  });

  it("replaying an answers file that names both the audience and what it implies records them all as answered", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    replay(bank, run, [
      { id: "pm.audience", value: "team" },
      { id: "pm.pricing", value: "internal" },
      { id: "pe.auth", value: "magic-link" },
      { id: "pe.tenancy", value: "shared" },
    ]);
    expect(run.decisions.get("pm.pricing")).toEqual({ id: "pm.pricing", value: "internal", status: "answered" });
    expect(run.decisions.get("pe.tenancy")).toEqual({ id: "pe.tenancy", value: "shared", status: "answered" });
    expect(run.conflicts).toEqual([]);
  });

  it("the sign-in and SEO labels hold for a personal tool, not only for a SaaS", () => {
    const auth = bank.questions.get("pe.auth")!.question.options.find((o) => o.value === "none")!;
    expect(auth.label).not.toMatch(/public tool/);
    const rendering = bank.questions.get("pe.rendering")!.question;
    expect(rendering.topic).toBe("SEO");
    const spa = rendering.options.find((o) => o.value === "spa")!;
    expect(spa.label).not.toMatch(/login/);
    expect(spa.consequence).not.toMatch(/login|marketing/);
  });
});

describe("replay settles a gate the file does not answer (matrix finding, D21)", () => {
  const recommended = (q: { options: { value: string; recommended?: boolean }[] }) => q.options.find((o) => o.recommended)!.value;

  it("with --answers alone, the missing gate takes its default first, so an answer it rules out is not applicable", () => {
    const run = createRun(bank);
    replay(bank, run, [{ id: "ad.impersonation", value: "audited" }]); // requires ad.admin-ui=builtin; default is none
    expect(run.decisions.get("ad.admin-ui")).toMatchObject({ value: "none", status: "defaulted" });
    expect(run.decisions.get("ad.impersonation")).toMatchObject({ status: "not-applicable" });
  });

  it("with --yes, the missing gate takes the recommended answer first, so the answer stands", () => {
    const run = createRun(bank);
    replay(bank, run, [{ id: "ad.impersonation", value: "audited" }], recommended);
    expect(run.decisions.get("pe.auth")).toMatchObject({ value: "email-password", status: "answered" }); // admin-ui's own gate
    expect(run.decisions.get("ad.admin-ui")).toMatchObject({ value: "builtin", status: "answered" });
    expect(run.decisions.get("ad.impersonation")).toMatchObject({ value: "audited", status: "answered" });
  });

  it("an entry that implies the missing gate is applied before the entry that needs it, whatever the file order", () => {
    const run = createRun(bank);
    replay(bank, run, [
      { id: "ad.impersonation", value: "audited" }, // needs ad.admin-ui=builtin
      { id: "pm.signup", value: "invite" }, // implies ad.admin-ui=builtin
    ]);
    expect(run.decisions.get("ad.admin-ui")).toMatchObject({ value: "builtin", status: "implied" });
    expect(run.decisions.get("ad.impersonation")).toMatchObject({ value: "audited", status: "answered" });
  });

  it("previews without hosting in the file are not applicable, and the hosting default is recorded", () => {
    const run = createRun(bank);
    replay(bank, run, [{ id: "do.previews", value: "per-pr" }]);
    expect(run.decisions.get("do.hosting")).toMatchObject({ value: "none", status: "defaulted" });
    expect(run.decisions.get("do.previews")).toMatchObject({ status: "not-applicable" });
  });
});
