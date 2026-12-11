// Adapters: the registry behind --agent. One entry per agent, keyed by the value a person types;
// the CLI resolves the flag here and the engine never sees the name again.

// Modules
import { claudeCodeAgent } from "./claude-code/index.js";
import { codexAgent } from "./codex/index.js";
import { geminiAgent } from "./gemini/index.js";
import { grokAgent } from "./grok/index.js";
import { museAgent } from "./muse/index.js";
import type { AgentAdapter } from "./types.js";

// The registry
const AGENTS = {
  claude: claudeCodeAgent,
  codex: codexAgent,
  grok: grokAgent,
  gemini: geminiAgent,
  muse: museAgent,
} satisfies Record<string, AgentAdapter>;

export type AgentName = keyof typeof AGENTS;

/** The valid values of --agent, in the order help lists them. */
export const AGENT_NAMES = Object.keys(AGENTS) as AgentName[];

/** The agents whose binary answers on this machine, in registry order. Probed in parallel. */
export async function detectAgents(): Promise<AgentName[]> {
  const found = await Promise.all(AGENT_NAMES.map(async (name) => ((await AGENTS[name].available()) ? name : null)));
  return found.filter((n): n is AgentName => n !== null);
}

/** The adapter for an --agent value; throws with the valid values when the name is unknown. */
export function agentByName(name: string): AgentAdapter {
  const agent = (AGENTS as Record<string, AgentAdapter>)[name];
  if (!agent) throw new Error(`Unknown agent "${name}". Valid: ${AGENT_NAMES.join(", ")}.`);
  return agent;
}

export { noAgent, offlineAdapter } from "./none.js";
export type { AgentAdapter, Capabilities, ModelAdapter, SelectResult } from "./types.js";
