// Engine: loads the question bank from questions/*.yaml, validates it against the schema and the
// cross-references, and indexes it. Everything else receives the Bank it returns.

// Modules
import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Ajv2020 as Ajv } from "ajv/dist/2020.js";
import YAML from "yaml";
import type { AgentWords } from "./adapters/types.js";
import type { Bank, Domain, Question } from "./types.js";

// Where the package lives
/** Repo root: works from src/ (tsx) and from dist/ (built). */
export const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

// Loading and validating
export class BankError extends Error {}

export interface LoadOptions {
  dir?: string;
  /** The agent's words; every {{placeholder}} in the bank is filled with them. Without words the bank is raw. */
  words?: AgentWords;
}

/** Every domain file in order, schema-valid and cross-checked; throws BankError listing every problem. */
export async function loadBank(options: LoadOptions = {}): Promise<Bank> {
  const dir = options.dir ?? join(packageRoot, "questions");
  const schema = JSON.parse(await readFile(join(packageRoot, "schema/domain.schema.json"), "utf8"));
  const ajv = new Ajv({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);

  const files = (await readdir(dir))
    .filter((f) => f.endsWith(".yaml"))
    .sort((a, b) => (a === "base.yaml" ? -1 : b === "base.yaml" ? 1 : a.localeCompare(b)));

  const domains: Domain[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const text = await readFile(join(dir, file), "utf8");
    const data = YAML.parse(options.words ? fillWords(text, options.words) : text) as Domain;
    if (!validate(data)) {
      for (const e of validate.errors ?? []) problems.push(`${file}: ${e.instancePath || "/"} ${e.message}`);
      continue;
    }
    domains.push(data);
  }
  domains.sort((a, b) => a.order - b.order);

  const questions: Bank["questions"] = new Map();
  for (const domain of domains) {
    for (const question of domain.questions) {
      if (questions.has(question.id)) problems.push(`duplicate question id ${question.id}`);
      questions.set(question.id, { question, domain });
      const recommended = question.options.filter((o) => o.recommended);
      if (recommended.length !== 1) problems.push(`${question.id}: exactly one recommended option required`);
      if (!question.options.some((o) => o.value === question.default)) problems.push(`${question.id}: default is not an option`);
    }
  }
  for (const { question } of questions.values()) {
    if (question.requires && !questions.has(question.requires.question)) problems.push(`${question.id}: requires unknown ${question.requires.question}`);
    for (const o of question.options) {
      for (const [k, v] of Object.entries(o.suppress ?? {})) {
        if (k === "why") continue;
        try {
          new RegExp(v);
        } catch {
          problems.push(`${question.id}=${o.value}: suppress.${k} is not a regular expression`);
        }
      }
      for (const imp of o.implies ?? []) {
        const target = questions.get(imp.question);
        if (!target) problems.push(`${question.id}=${o.value}: implies unknown ${imp.question}`);
        else if (!target.question.options.some((x) => x.value === imp.value)) problems.push(`${question.id}=${o.value}: implies ${imp.question}=${imp.value}, not an option`);
        for (const a of imp.accepts ?? []) if (target && !target.question.options.some((x) => x.value === a)) problems.push(`${question.id}=${o.value}: implies ${imp.question} accepts ${a}, not an option`);
      }
    }
  }
  if (problems.length) throw new BankError(`The question bank is invalid:\n${problems.join("\n")}`);
  return { domains, questions };
}

// Words
/** Every {{placeholder}} the words know, replaced; unknown braces are left alone. */
export function fillWords(text: string, words: AgentWords): string {
  return text.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in words ? words[k as keyof AgentWords] : m));
}

// Lookups
/** Gated domains in order (excludes base and always-on domains). */
export function gatedDomains(bank: Bank): Domain[] {
  return bank.domains.filter((d) => d.gate);
}

/** The value of a question's recommended option; the bank guarantees exactly one. */
export function recommendedValue(q: Question): string {
  return q.options.find((o) => o.recommended)!.value;
}
