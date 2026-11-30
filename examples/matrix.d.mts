// Types for examples/matrix.mjs, so the tests typecheck.
export interface Combination {
  name: string;
  base: "defaults" | "recommended";
  answers: Record<string, string>;
}
export interface Row extends Combination {
  generated: boolean;
  error?: string;
  fidelity: { ok: boolean; notApplicable: string[]; problems?: string[] };
  enforcement: { summary: string; problems: string[] };
  invariants: string[];
  checks?: { name: string; ok: boolean; output?: string }[];
}
export interface MatrixOptions {
  bases?: ("defaults" | "recommended")[];
  only?: string[];
  named?: boolean;
  out?: string;
  jobs?: number;
  check?: boolean;
}
export function combinations(bank: { file: string; data: any }[], options?: MatrixOptions): Combination[];
export function invariants(tree: string): Promise<string[]>;
export function runMatrix(options?: MatrixOptions): Promise<{ ok: boolean; rows: Row[]; reportPath: string }>;
export function composeOnBase(baseDir: string, tree: string): Promise<void>;
