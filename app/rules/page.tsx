import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { DEFAULT_RULES } from "@/lib/default-rules";
import { CHECK_RULES_MESSAGE, getSavedRules } from "@/lib/rule-set";
import { Card, PageHeading, PageWidth } from "@/components/ui";
import { RulesForm } from "./rules-form";

export default async function Rules() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const ruleSet = await getSavedRules(session.user.id);
  // No saved row yet: this is the check before the first upload.
  const firstTime = !ruleSet;

  return (
    <PageWidth>
      <PageHeading>Your style rules</PageHeading>
      {firstTime && (
        <p role="status" className="mb-6 rounded-lg bg-accent-soft px-4 py-3 text-accent-strong">
          {CHECK_RULES_MESSAGE}
        </p>
      )}
      <div className="mb-6 space-y-2 text-muted">
        <p>
          These rules tell Report Harmonizer how to rewrite your report. It
          applies them to every paragraph, so the more specific they are, the
          more the report changes.
        </p>
        <p>
          Whatever your rules say, it never changes facts, numbers, names or
          quotes.
        </p>
      </div>
      <Card>
        <RulesForm initialBody={ruleSet?.body ?? DEFAULT_RULES} firstTime={firstTime} />
      </Card>
    </PageWidth>
  );
}
