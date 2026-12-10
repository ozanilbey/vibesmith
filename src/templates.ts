// Engine: reads templates/<key>.tpl and fills its placeholders: {{name}}, {{idea}}, {{idea_jsx}} (the
// idea escaped for JSX text) and the agent's words ({{rulesFile}}, {{settingsFile}}, {{hooksDir}},
// {{skillsDir}}, {{agent}}, {{generator}}, {{package}}). Nothing cleverer: the bank decides what to
// write, templates only say how. materialize.ts is the caller.

// Modules
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { AgentWords } from "./adapters/types.js";
import { packageRoot } from "./bank.js";

// Where templates live
export type TemplateVars = AgentWords & {
  name: string;
  idea: string;
};

/** The variables for one run: the project's name and idea plus the agent's words. */
export function templateVars(meta: { name: string; idea: string }, words: AgentWords): TemplateVars {
  return { ...words, name: meta.name, idea: meta.idea };
}

export const templatesDir = join(packageRoot, "templates");

// Existence
export class MissingTemplateError extends Error {
  constructor(public readonly keys: string[]) {
    super(`Missing templates: ${keys.join(", ")}`);
  }
}

/** Whether templates/<key>.tpl exists. */
export async function templateExists(key: string): Promise<boolean> {
  try {
    await access(join(templatesDir, `${key}.tpl`));
    return true;
  } catch {
    return false;
  }
}

// Rendering
/** The template file for a key with its placeholders filled. */
export async function renderTemplate(key: string, vars: TemplateVars): Promise<string> {
  const raw = await readFile(join(templatesDir, `${key}.tpl`), "utf8");
  return fillPlaceholders(raw, vars);
}

/** The idea as JSX text: quotes, braces and angle brackets escaped so a template can place it in markup. */
export function jsxText(text: string): string {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;", "{": "&#123;", "}": "&#125;" };
  return text.replace(/[&<>"'{}]/g, (c) => map[c] ?? c);
}

/** The placeholders of a template text replaced; unknown braces are left alone. */
export function fillPlaceholders(raw: string, vars: TemplateVars): string {
  return raw.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k === "idea_jsx" ? jsxText(vars.idea) : k in vars ? vars[k as keyof TemplateVars] : m));
}

/** Which of these keys have no template file. Used before writing anything. */
export async function missingTemplates(keys: Iterable<string>): Promise<string[]> {
  const missing: string[] = [];
  for (const k of new Set(keys)) if (!(await templateExists(k))) missing.push(k);
  return missing.sort();
}
