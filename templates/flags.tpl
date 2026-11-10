// Created by create-claude-app for decision pm.flags=db-flags. See DECISIONS.md.
// isEnabled(flag, context) on the server. The whole table is cached in memory for 30 seconds per
// process, so a flip from the admin UI reaches every instance within half a minute and a flag
// read costs nothing on the hot path. Remove a flag within two releases of full rollout.
import { db } from "@/db";
import {
  featureFlagOverrides,
  featureFlags,
  type FeatureFlag,
  type FeatureFlagOverride,
} from "@/db/schema/flags";

const TTL_MS = 30_000;

interface Snapshot {
  loadedAt: number;
  flags: Map<string, FeatureFlag>;
  /** flagKey -> subjectId -> enabled */
  overrides: Map<string, Map<string, boolean>>;
}

let snapshot: Snapshot | undefined;
let loading: Promise<Snapshot> | undefined;

export interface FlagContext {
  userId?: string;
  organisationId?: string;
}

/** Unknown flags are off. A user override beats an organisation override, which beats the global switch. */
export async function isEnabled(flag: string, context: FlagContext = {}): Promise<boolean> {
  const current = await load();
  const overrides = current.overrides.get(flag);
  if (overrides) {
    if (context.userId !== undefined && overrides.has(context.userId))
      return overrides.get(context.userId)!;
    if (context.organisationId !== undefined && overrides.has(context.organisationId))
      return overrides.get(context.organisationId)!;
  }
  return current.flags.get(flag)?.enabled ?? false;
}

/** Forget the cache, for tests and right after the admin UI changes a flag in this process. */
export function invalidateFlags(): void {
  snapshot = undefined;
}

async function load(): Promise<Snapshot> {
  if (snapshot && Date.now() - snapshot.loadedAt < TTL_MS) return snapshot;
  loading ??= fetchSnapshot().finally(() => {
    loading = undefined;
  });
  snapshot = await loading;
  return snapshot;
}

async function fetchSnapshot(): Promise<Snapshot> {
  const [flagRows, overrideRows]: [FeatureFlag[], FeatureFlagOverride[]] = await Promise.all([
    db.select().from(featureFlags),
    db.select().from(featureFlagOverrides),
  ]);
  const overrides = new Map<string, Map<string, boolean>>();
  for (const row of overrideRows) {
    const perFlag = overrides.get(row.flagKey) ?? new Map<string, boolean>();
    perFlag.set(row.subjectId, row.enabled);
    overrides.set(row.flagKey, perFlag);
  }
  return { loadedAt: Date.now(), flags: new Map(flagRows.map((row) => [row.key, row])), overrides };
}
