// Created by create-claude-app (security). See DECISIONS.md.
// Every input that crosses a trust boundary is parsed here before use. The error message never
// echoes the input, so it is safe to return to a client.
import type { z } from "zod";

export class ValidationError extends Error {
  readonly status = 400;
  readonly issues: { path: string; message: string }[];

  constructor(issues: { path: string; message: string }[]) {
    super("Invalid input");
    this.name = "ValidationError";
    this.issues = issues;
  }
}

/** Parse unknown input with a zod schema. Throws ValidationError, never leaks the input. */
export function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    );
  }
  return result.data;
}

/** Parse a FormData (server action or route handler). Repeated keys become arrays. */
export function parseForm<T extends z.ZodTypeAny>(schema: T, formData: FormData): z.infer<T> {
  const input: Record<string, unknown> = {};
  for (const key of new Set(formData.keys())) {
    const values = formData.getAll(key);
    input[key] = values.length > 1 ? values : values[0];
  }
  return parse(schema, input);
}
