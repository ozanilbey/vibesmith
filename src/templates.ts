// Templates live in templates/<key>.tpl and are plain text with {{name}}, {{idea}} and {{idea_jsx}}
// (the idea escaped for JSX text) placeholders. Nothing cleverer: the bank decides what to write, templates only say how.
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { packageRoot } from "./bank.js";

export interface TemplateVars {
  name: string;
  idea: string;
}

export const templatesDir = join(packageRoot, "templates");

export class MissingTemplateError extends Error {
  constructor(public readonly keys: string[]) {
    super(`Missing templates: ${keys.join(", ")}`);
  }
}

export async function templateExists(key: string): Promise<boolean> {
  try {
    await access(join(templatesDir, `${key}.tpl`));
    return true;
  } catch {
    return false;
  }
}

export async function renderTemplate(key: string, vars: TemplateVars): Promise<string> {
  const raw = await readFile(join(templatesDir, `${key}.tpl`), "utf8");
  return render(raw, vars);
}

/** The idea as JSX text: quotes, braces and angle brackets escaped so a template can place it in markup. */
export function jsxText(text: string): string {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;", "{": "&#123;", "}": "&#125;" };
  return text.replace(/[&<>"'{}]/g, (c) => map[c] ?? c);
}

export function render(raw: string, vars: TemplateVars): string {
  return raw.replace(/\{\{(name|idea|idea_jsx)\}\}/g, (_, k: string) => (k === "idea_jsx" ? jsxText(vars.idea) : vars[k as keyof TemplateVars]));
}

/** Which of these keys have no template file. Used before writing anything. */
export async function missingTemplates(keys: Iterable<string>): Promise<string[]> {
  const missing: string[] = [];
  for (const k of new Set(keys)) if (!(await templateExists(k))) missing.push(k);
  return missing.sort();
}
