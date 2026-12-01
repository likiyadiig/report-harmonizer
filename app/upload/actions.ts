"use server";

import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDocx } from "@/lib/docx";
import { processJob } from "@/lib/process-job";
import { DocxReadError, MIN_WORDS, readParagraphs } from "@/lib/read-docx";
import { CHECK_RULES_MESSAGE, getSavedRules } from "@/lib/rule-set";
import { SUBSCRIBE_MESSAGE, hasActiveSubscription } from "@/lib/subscription";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  MODEL,
  PROMPT_VERSION,
  getUploadDir,
} from "@/lib/config";

export type UploadState = { message: string };

export async function uploadReport(
  _prevState: UploadState,
  formData: FormData,
): Promise<UploadState> {
  // Server Actions can be called directly, so check the session here too,
  // not only on the page.
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  // Checked here, not only by hiding the form: anyone can sign in, and a
  // hand-made request could still call this action. Nothing is read,
  // saved or sent to Claude without an active subscription.
  if (!(await hasActiveSubscription(session.user.id))) {
    console.log("UPLOAD_REFUSED code=not_subscribed");
    return { message: SUBSCRIBE_MESSAGE };
  }

  // Before the first report, the user must have saved their rules once on
  // /rules. Checked here too, not only by the pages, for the same reason
  // as the subscription.
  const ruleSet = await getSavedRules(session.user.id);
  if (!ruleSet) {
    console.log("UPLOAD_REFUSED code=rules_not_saved");
    return { message: CHECK_RULES_MESSAGE };
  }

  const file = formData.get("file");
  // With no file chosen, browsers still send an empty, unnamed file.
  if (!(file instanceof File) || file.name === "") {
    return { message: "Choose a .docx file to upload." };
  }
  if (!file.name.toLowerCase().endsWith(".docx")) {
    return { message: "Only Word files (.docx) can be uploaded." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { message: `This file is over ${MAX_UPLOAD_MB} MB.` };
  }
  if (file.size === 0) {
    return { message: "This file is empty." };
  }

  // Check the content, not just the name: a renamed PDF or text file fails.
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isDocx(bytes)) {
    return {
      message:
        "This file isn't a valid Word document, even though it ends in .docx.",
    };
  }

  let uploadDir: string;
  try {
    uploadDir = getUploadDir();
  } catch (error) {
    console.error(error);
    return { message: "Uploads aren't set up on the server yet." };
  }

  const job = await db.job.create({
    data: {
      userId: session.user.id,
      status: "queued",
      originalFilename: file.name,
      rulesSnapshot: ruleSet.body,
      model: MODEL,
      promptVersion: PROMPT_VERSION,
    },
  });

  try {
    // Only the app's own user can open the folder or read the files.
    await mkdir(uploadDir, { recursive: true, mode: 0o700 });
    await writeFile(path.join(uploadDir, `${job.id}.docx`), bytes, {
      mode: 0o600,
    });
  } catch (error) {
    // Don't leave a queued job behind, or the part of the file that was
    // written before the save failed.
    console.error(error);
    await discardUpload(uploadDir, job.id);
    return { message: "The file couldn't be saved. Please try again." };
  }

  // Read the paragraphs now, so a file we can't work with is turned away
  // at upload instead of failing later. Only the count is stored.
  let paragraphsTotal: number;
  try {
    const { paragraphs } = await readParagraphs(job.id);
    paragraphsTotal = paragraphs.filter((p) => p.eligible).length;
  } catch (error) {
    // Log a fixed message and codes only, never an error's message or
    // stack: those could contain a file path or text from the report.
    if (error instanceof DocxReadError) {
      console.error(`Reading upload failed: ${error.code}`);
    } else {
      const name = error instanceof Error ? error.name : typeof error;
      const code = (error as { code?: unknown } | null)?.code;
      console.error(
        `Reading upload failed: unexpected ${name}` +
          (typeof code === "string" ? ` (${code})` : ""),
      );
    }
    await discardUpload(uploadDir, job.id);
    return {
      message:
        error instanceof DocxReadError && error.code === "too_large"
          ? "This document is too large to process."
          : "This file couldn't be read as a Word document.",
    };
  }

  if (paragraphsTotal === 0) {
    await discardUpload(uploadDir, job.id);
    return {
      message: `We didn't find any paragraphs to harmonize. Only paragraphs of ${MIN_WORDS} words or more are edited, so headings, short table entries and empty lines are left as they are.`,
    };
  }

  await db.job.update({ where: { id: job.id }, data: { paragraphsTotal } });

  // Harmonizing takes minutes, so it runs after the response is sent and
  // the user lands on the job page right away. It must be scheduled
  // before redirect(), which ends this function.
  after(() => processJob(job.id));

  redirect(`/jobs/${job.id}`);
}

// Removes a rejected upload: the saved file and its job. A client report
// must never stay on the server for a job that won't run.
async function discardUpload(uploadDir: string, jobId: string) {
  await rm(path.join(uploadDir, `${jobId}.docx`), { force: true });
  await db.job.delete({ where: { id: jobId } });
}
