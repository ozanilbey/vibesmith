// Types: scripts/lib.mjs, so TypeScript tests can import the bank loader.
export const root: string;
export const questionsDir: string;
export interface BankFile {
  file: string;
  data: any;
}
export function loadBank(): BankFile[];
export function allActions(bank: BankFile[]): Generator<{ file: string; domain: string; owner: string; action: any }>;
export function allQuestions(bank: BankFile[]): Generator<{ file: string; domain: string; data: any; q: any }>;
export const CLAUDE_WORDS: { agent: string; generator: string; package: string; rulesFile: string; skillsDir: string; settingsFile: string; hooksDir: string };
export function fillWords(text: string, words?: Record<string, string>): string;
