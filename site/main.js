// vibesmith site: theme toggle, install tabs, copy buttons, scroll reveal, the typed terminal and the
// flow highlight. Plain DOM, no dependencies; everything degrades to static content without it.

// Theme: follow the system until the person picks one; remember the pick
const root = document.documentElement;
const stored = localStorage.getItem("vibesmith-theme");
if (stored === "light" || stored === "dark") root.dataset.theme = stored;
document.querySelector("[data-theme-toggle]")?.addEventListener("click", () => {
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  localStorage.setItem("vibesmith-theme", root.dataset.theme);
});

// Install tabs: the command per agent
const COMMANDS = {
  claude: { command: "npx @vibesmith/claude", note: "Published as 0.1.0-alpha.1. The other agents run from the same package with <code>--agent</code>; their own one-line packages follow." },
  codex: { command: "npx @vibesmith/claude --agent codex", note: "Writes <code>AGENTS.md</code>, <code>.codex/hooks.json</code> and the same hook scripts. <code>@vibesmith/codex</code> follows once the Codex run is verified." },
  grok: { command: "npx @vibesmith/claude --agent grok", note: "Writes <code>AGENTS.md</code> and <code>.grok/hooks/vibesmith.json</code>. <code>@vibesmith/grok</code> follows once the Grok Build run is verified." },
  gemini: { command: "npx @vibesmith/claude --agent gemini", note: "Writes <code>GEMINI.md</code> and hooks in <code>.gemini/settings.json</code>. <code>@vibesmith/gemini</code> follows once the Gemini CLI run is verified." },
  muse: { command: "npx @vibesmith/claude --agent muse", note: "Writes <code>AGENTS.md</code> and <code>.muse/hooks.json</code>. <code>@vibesmith/muse</code> follows once the Muse Code run is verified." },
};
const install = document.querySelector("[data-install]");
if (install) {
  const tabs = [...install.querySelectorAll("[data-tab]")];
  const command = install.querySelector("[data-command]");
  const note = install.querySelector("[data-install-note]");
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      for (const t of tabs) t.setAttribute("aria-selected", String(t === tab));
      const entry = COMMANDS[tab.dataset.tab];
      command.textContent = entry.command;
      note.innerHTML = entry.note;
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
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
