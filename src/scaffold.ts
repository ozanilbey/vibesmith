// Runs the fixed base scaffold (create-next-app) and npm install. The only place shell
// commands run. Skippable for tests and dry runs.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export interface ScaffoldStep {
  command: string;
  why: string;
}

export function substitute(command: string, vars: { name: string }): string {
  return command.replace(/\{\{name\}\}/g, vars.name);
}

export async function runScaffold(steps: ScaffoldStep[], targetDir: string, name: string, log: (line: string) => void): Promise<void> {
  await mkdir(dirname(targetDir), { recursive: true });
  for (const step of steps) {
    const cmd = substitute(step.command, { name });
    log(`$ ${cmd}`);
    await sh(cmd, dirname(targetDir));
  }
}

export async function npmInstall(dir: string): Promise<void> {
  await sh("npm install --no-audit --no-fund", dir);
}

/** create-next-app's own files and the engine's generated files are not prettier-clean; format once. */
export async function formatProject(dir: string): Promise<void> {
  try {
    await sh("npx prettier --write . --log-level warn", dir);
  } catch {
    /* formatting is best effort; check:format will report */
  }
}

export async function runCheck(dir: string): Promise<{ ok: boolean; output: string }> {
  try {
    const output = await sh("npm run check", dir);
    return { ok: true, output };
  } catch (e) {
    return { ok: false, output: e instanceof Error ? e.message : String(e) };
  }
}

function sh(command: string, cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, { cwd, shell: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1", NEXT_TELEMETRY_DISABLED: "1" } });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${command} exited ${code}\n${out.slice(-4000)}`))));
  });
}
