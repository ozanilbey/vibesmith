// vibesmith site: theme toggle, the cycling command title, install tabs, copy buttons, scroll reveal,
// the question story, the typed terminal and the flow highlight. Plain DOM, no dependencies; everything
// degrades to static content without it.

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Theme: follow the system until the person picks one; remember the pick
const root = document.documentElement;
const stored = localStorage.getItem("vibesmith-theme");
if (stored === "light" || stored === "dark") root.dataset.theme = stored;
document.querySelector("[data-theme-toggle]")?.addEventListener("click", () => {
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  localStorage.setItem("vibesmith-theme", root.dataset.theme);
});

// Agents: one command each; today every one runs from the published package with its flag
const AGENTS = [
  { key: "claude", name: "Claude Code", glyph: "C", command: "create-claude-app", install: "npx create-claude-app", model: "claude-code", handoff: 'claude --permission-mode plan "$(cat BUILD_PROMPT.md)"',
    note: "Writes <code>CLAUDE.md</code>, <code>.claude/settings.json</code> and the hook scripts, then hands off to <code>claude --permission-mode plan</code>." },
  { key: "codex", name: "Codex", glyph: "X", command: "create-codex-app", install: "npx create-codex-app", model: "codex", handoff: 'codex --sandbox read-only "$(cat BUILD_PROMPT.md)"',
    note: "Writes <code>AGENTS.md</code>, <code>.codex/hooks.json</code> and the hook scripts, then hands off to <code>codex --sandbox read-only</code>." },
  { key: "grok", name: "Grok Build", glyph: "G", command: "create-grok-app", install: "npx create-grok-app", model: "grok", handoff: 'grok --trust --plan "$(cat BUILD_PROMPT.md)"',
    note: "Writes <code>AGENTS.md</code>, <code>.grok/hooks/vibesmith.json</code> and the hook scripts, then hands off to <code>grok --trust --plan</code>." },
  { key: "gemini", name: "Gemini CLI", glyph: "✦", command: "create-gemini-app", install: "npx create-gemini-app", model: "gemini", handoff: 'gemini --approval-mode plan -i "$(cat BUILD_PROMPT.md)"',
    note: "Writes <code>GEMINI.md</code>, <code>.gemini/settings.json</code> and the hook scripts, then hands off to <code>gemini --approval-mode plan</code>." },
  { key: "muse", name: "Muse Code", glyph: "M", command: "create-muse-app", install: "npx create-muse-app", model: "muse", handoff: "muse --trust-workspace   # then paste BUILD_PROMPT.md",
    note: "Writes <code>AGENTS.md</code>, <code>.muse/hooks.json</code> and the hook scripts, then hands off to <code>muse --trust-workspace</code>." },
];
// Auto is a tab, not a step in the cycle: it finds the coding agents on the machine and picks or asks
const AUTO = { key: "auto", name: "A coding agent", glyph: "A", command: "vibesmith", install: "npx vibesmith",
  note: "Finds the coding agents installed on your machine. One: runs its command. Several: asks which. Then the run is the same." };
let current = AGENTS[0];

// The hero title cycles through the agents until a tab pins one; the install block and the terminal follow
const hero = document.querySelector("[data-hero]");
const title = document.querySelector("[data-title]");
const mark = document.querySelector("[data-mark]");
const install = document.querySelector("[data-install]");
const tabs = install ? [...install.querySelectorAll("[data-tab]")] : [];
const commands = document.querySelectorAll("[data-command]");
const note = install?.querySelector("[data-install-note]");

function show(agent, { animate = true } = {}) {
  current = agent;
  const swap = () => {
    title.textContent = agent.command;
    mark.className = `mark mark--${agent.key}`;
    mark.textContent = agent.glyph;
    title.classList.remove("is-leaving");
  };
  if (animate && !reduced) {
    title.classList.add("is-leaving");
    setTimeout(swap, 350);
  } else swap();
  for (const t of tabs) t.setAttribute("aria-selected", String(t.dataset.tab === agent.key));
  for (const el of commands) el.textContent = agent.install;
  for (const el of document.querySelectorAll("[data-agent-name]")) el.textContent = agent.name;
  if (note) note.innerHTML = agent.note;
  if (!agent.model) return;
  for (const el of document.querySelectorAll("[data-terminal-name]")) el.textContent = agent.command;
  for (const el of document.querySelectorAll("[data-terminal-model]")) el.textContent = agent.model;
  for (const el of document.querySelectorAll("[data-terminal-handoff]")) el.textContent = agent.handoff;
}

let cycle = null;
let pinned = false;
function startCycle() {
  if (reduced || pinned || cycle) return;
  cycle = setInterval(() => {
    const i = AGENTS.indexOf(current);
    show(AGENTS[(i + 1) % AGENTS.length]);
  }, 2800);
}
function stopCycle() {
  clearInterval(cycle);
  cycle = null;
}
if (title && hero) {
  startCycle();
  hero.addEventListener("mouseenter", stopCycle);
  hero.addEventListener("mouseleave", startCycle);
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      pinned = true;
      stopCycle();
      show(tab.dataset.tab === "auto" ? AUTO : AGENTS.find((a) => a.key === tab.dataset.tab));
    });
  }
}

// Copy buttons: the command next to them, or the one in data-copy
for (const button of document.querySelectorAll("[data-copy]")) {
  button.addEventListener("click", async () => {
    const text = button.dataset.copy || button.parentElement.querySelector("code")?.textContent.replace(/^\$\s*/, "") || "";
    try {
      await navigator.clipboard.writeText(text.trim());
      button.dataset.copied = "1";
      button.textContent = "Copied";
      setTimeout(() => {
        delete button.dataset.copied;
        button.textContent = "Copy";
      }, 1600);
    } catch {
      button.textContent = "Select and copy";
    }
  });
}

// Reveal on scroll, once; nothing moves when the person asked for reduced motion
const revealables = document.querySelectorAll(".reveal, .tier--blocked");
if (reduced || !("IntersectionObserver" in window)) {
  for (const el of revealables) el.classList.add("is-visible");
} else {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("is-visible");
        io.unobserve(e.target);
      }
    },
    { threshold: 0.15 },
  );
  for (const el of revealables) io.observe(el);
}

// The question story: six questions from the bank, in the bank's words. One plays at a time:
// the question is typed, the answers appear, one is picked, and what it means in code follows.
const QUESTIONS = [
  { id: "pe.rendering", domain: "Product engineering", short: "Found by Google?", tier: "blocked",
    prompt: "Should people be able to find your public pages through Google?",
    options: ["Yes, public pages must be indexable", "No, nothing public needs to be found by search"], pick: 0, recommended: 0,
    then: "Public routes live in app/(public) as server components, with a sitemap and robots.txt. A hook refuses any edit that adds \"use client\" there, and a check renders each public page without JavaScript." },
  { id: "pm.pricing", domain: "Product management", short: "Who pays, and how?", tier: "gate",
    prompt: "How will you charge for this?",
    options: ["Per seat, monthly or yearly", "By usage, metered", "One flat subscription", "Free, at least for now"], pick: 0,
    then: "Stripe subscriptions sized by active members, a plans file, one entitlements module that is the only place limits are read, a webhook route, and a test that an over-limit invite is refused server-side." },
  { id: "pe.tenancy", domain: "Product engineering", short: "Teams, alone, or together?", tier: "gate",
    prompt: "Do people work in separate teams, alone, or all together?",
    options: ["In teams, and data must stay inside the team", "Alone, each person has their own account", "Together, in one shared workspace"], pick: 0,
    then: "organisations and memberships tables, an active organisation in the session, organisation_id on every domain table, and a test that reads another tenant's row and must fail. Roles become required." },
  { id: "ad.audit", domain: "Administration", short: "Who changed what?", tier: "gate",
    prompt: "Do you need a record of who changed what, and when?",
    options: ["Yes", "No"], pick: 0, recommended: 0,
    then: "An audit_log table, an audit() helper that takes actor, action, target and a diff, and a test that every exported server action in app/ writes an audit row." },
  { id: "pm.privacy", domain: "Product management", short: "Users in the EU?", tier: "gate",
    prompt: "Will you have users in the EU or UK?",
    options: ["Yes", "No, or not yet"], pick: 0,
    then: "A consent banner gating analytics, account export and deletion endpoints, a retention note in DECISIONS.md, and a test that deletion removes the user's rows." },
  { id: "do.stop-check", domain: "DevOps", short: "Stop while a check fails?", tier: "blocked",
    prompt: () => `When ${current.model ? current.name : "the agent"} thinks it is done, should it be allowed to stop while a check fails?`,
    options: ["No, keep working until the checks pass", "Yes, but show me the failing check"], pick: 0,
    then: "A Stop hook runs npm run check:fast and refuses to end the turn while it fails, feeding the output back to the agent. The slow checks stay with npm run check and CI." },
];

const story = document.querySelector("[data-story]");
if (story) {
  const list = story.querySelector("[data-story-list]");
  const domain = story.querySelector("[data-story-domain]");
  const qid = story.querySelector("[data-story-id]");
  const promptEl = story.querySelector("[data-story-prompt]");
  const caret = story.querySelector("[data-story-caret]");
  const options = story.querySelector("[data-story-options]");
  const then = story.querySelector("[data-story-then]");
  const tier = story.querySelector("[data-story-tier]");
  const consequence = story.querySelector("[data-story-consequence]");
  let run = 0;

  QUESTIONS.forEach((q, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.role = "tab";
    b.setAttribute("aria-selected", "false");
    b.innerHTML = `<span class="story__n mono">${String(i + 1).padStart(2, "0")}</span><span>${q.short}</span>`;
    b.addEventListener("click", () => play(i));
    li.append(b);
    list.append(li);
  });
  const buttons = [...list.querySelectorAll("button")];

  async function play(i) {
    const me = ++run;
    const q = QUESTIONS[i];
    const text = typeof q.prompt === "function" ? q.prompt() : q.prompt;
    for (const b of buttons) b.setAttribute("aria-selected", String(buttons[i] === b));
    domain.textContent = q.domain;
    qid.textContent = q.id;
    then.classList.remove("is-in");
    options.innerHTML = "";
    tier.textContent = q.tier;
    tier.dataset.tier = q.tier;
    consequence.textContent = q.then;
    for (const [n, label] of q.options.entries()) {
      const li = document.createElement("li");
      li.innerHTML = `<i class="dot" aria-hidden="true"></i><span>${label}</span>${q.recommended === n ? '<span class="rec">recommended</span>' : ""}`;
      options.append(li);
    }
    const items = [...options.children];
    if (reduced) {
      promptEl.textContent = text;
      caret.hidden = true;
      items.forEach((li) => li.classList.add("is-in"));
      items[q.pick].classList.add("is-picked");
      then.classList.add("is-in");
      return;
    }
    promptEl.textContent = "";
    caret.hidden = false;
    for (const ch of text) {
      if (me !== run) return;
      promptEl.textContent += ch;
      await wait(ch === " " ? 14 : 22);
    }
    await wait(250);
    caret.hidden = true;
    for (const li of items) {
      if (me !== run) return;
      li.classList.add("is-in");
      await wait(220);
    }
    await wait(550);
    if (me !== run) return;
    items[q.pick].classList.add("is-picked");
    await wait(500);
    if (me !== run) return;
    then.classList.add("is-in");
  }

  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      play(0);
      io.disconnect();
    },
    { threshold: 0.3 },
  );
  if (reduced || !("IntersectionObserver" in window)) play(0);
  else io.observe(story);
}

// The terminal types itself once it scrolls in
const terminal = document.querySelector("[data-terminal]");
if (terminal && !reduced) {
  terminal.querySelectorAll(".t-line").forEach((line, i) => line.style.setProperty("--i", String(i)));
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      terminal.classList.add("typing");
      io.disconnect();
    },
    { threshold: 0.2 },
  );
  io.observe(terminal);
}

// The flow lights up step by step, then rests on the last one; hovering a step moves the light
const flow = document.querySelector("[data-flow]");
if (flow) {
  const steps = [...flow.querySelectorAll("[data-step]")];
  const light = (n) => steps.forEach((s) => s.classList.toggle("is-active", s.dataset.step === String(n)));
  let timer = null;
  const play = () => {
    if (reduced) return light(5);
    let n = 1;
    light(n);
    timer = setInterval(() => {
      n += 1;
      light(n);
      if (n >= steps.length) clearInterval(timer);
    }, 900);
  };
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      play();
      io.disconnect();
    },
    { threshold: 0.3 },
  );
  io.observe(flow);
  for (const s of steps) s.addEventListener("mouseenter", () => {
    if (timer) clearInterval(timer);
    light(s.dataset.step);
  });
}
