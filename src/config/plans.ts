const MB = 1_000_000;
const GB = 1_000 * MB;

/** The admin page warns when this much of a limit is used. */
export const warnAt = 0.7;

/**
 * What each Supabase plan includes. An admin picks the plan on the admin page, and the warning follows it.
 * Check https://supabase.com/pricing if Supabase changes these.
 */
export const plans = {
  free: { name: "Free", databaseBytes: 500 * MB, fileBytes: 1 * GB },
  pro: { name: "Pro", databaseBytes: 8 * GB, fileBytes: 100 * GB },
} as const;

export type PlanId = keyof typeof plans;
