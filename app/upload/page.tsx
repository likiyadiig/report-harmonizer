import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from "@/lib/config";
import { getSavedRules } from "@/lib/rule-set";
import { hasActiveSubscription } from "@/lib/subscription";
import { RulesPreview } from "@/components/rules-preview";
import { SubscribeNotice } from "@/components/subscribe-notice";
import { Card, PageHeading, PageWidth } from "@/components/ui";
import { UploadForm } from "./upload-form";

export default async function Upload() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const subscribed = await hasActiveSubscription(session.user.id);

  // A subscriber who has never saved their rules checks them first. The
  // upload action refuses them as well.
  const ruleSet = subscribed ? await getSavedRules(session.user.id) : null;
  if (subscribed && !ruleSet) redirect("/rules");

  return (
    <PageWidth>
      <PageHeading>Upload a report</PageHeading>
      <Card>
        {ruleSet ? (
          <>
            <RulesPreview body={ruleSet.body} />
            <UploadForm maxBytes={MAX_UPLOAD_BYTES} maxMb={MAX_UPLOAD_MB} />
          </>
        ) : (
          <SubscribeNotice />
        )}
      </Card>
    </PageWidth>
  );
}
