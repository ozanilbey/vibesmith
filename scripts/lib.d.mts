// Types for scripts/lib.mjs, so TypeScript tests can import the bank loader.
export const root: string;
export const questionsDir: string;
export interface BankFile {
  file: string;
  data: any;
}
export function loadBank(): BankFile[];
export function allActions(bank: BankFile[]): Generator<{ file: string; domain: string; owner: string; action: any }>;
export function allQuestions(bank: BankFile[]): Generator<{ file: string; domain: string; data: any; q: any }>;
