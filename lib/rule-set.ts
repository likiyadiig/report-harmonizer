import "server-only";

import { db } from "@/lib/db";

// Shown on /rules, on the home page and by the upload action to a user who
// has never saved their rules.
export const CHECK_RULES_MESSAGE =
  "Check your style rules before your first report. You can keep the defaults.";

// A RuleSet row is only created when the user saves on /rules, so having
// one means they have looked at their rules at least once. Before their
// first upload, every user must save once, even if they keep the defaults.
export async function getSavedRules(userId: string) {
  return db.ruleSet.findUnique({ where: { userId } });
}
