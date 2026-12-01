import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeDocx } from "./helpers/make-docx.mjs";

// Before their first report, a subscriber must save their rules once on
// /rules, even if they keep the defaults. The pages send them there, and
// the upload action refuses them itself.

const mocks = vi.hoisted(() => ({
  // The signed-in user's saved rules, or null when they never saved.
  ruleSet: null as { body: string } | null,
  upserts: [] as unknown[],
  jobs: [] as Record<string, unknown>[],
  background: 0,
}));

vi.mock("@/lib/db", () => ({
  db: {
    // Always a subscriber: these tests are about the rules check only.
    user: { findUnique: async () => ({ subscriptionStatus: "active" }) },
    ruleSet: {
      findUnique: async () => mocks.ruleSet,
      upsert: async (args: { create: { body: string } }) => {
        mocks.upserts.push(args);
        mocks.ruleSet = { body: args.create.body };
        return mocks.ruleSet;
      },
    },
    job: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const job = { id: "job1", ...data };
        mocks.jobs.push(job);
        return job;
      },
      update: async () => ({}),
      delete: async () => ({}),
    },
  },
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: async () => ({ user: { id: "user1", email: "a@example.com" } }) } },
}));
vi.mock("@/lib/process-job", () => ({ processJob: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/server", () => ({
  after: () => {
    mocks.background++;
  },
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect to ${url}`);
  },
}));

const { uploadReport } = await import("@/app/upload/actions");
const { saveRules } = await import("@/app/rules/actions");
const { default: UploadPage } = await import("@/app/upload/page");
const { default: RulesPage } = await import("@/app/rules/page");
const { default: HomePage } = await import("@/app/page");

const CHECK_RULES =
  "Check your style rules before your first report. You can keep the defaults.";
const SAVED_RULES = "- Write 'we' instead of the passive voice.\n- Use British spelling.";

const DOCUMENT_XML =
  '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
  "<w:p><w:r><w:t>This paragraph has more than enough words to be harmonized by the app.</w:t></w:r></w:p>" +
  "</w:body></w:document>";

let uploadDir: string;
let log: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  mocks.ruleSet = null;
  mocks.upserts = [];
  mocks.jobs = [];
  mocks.background = 0;
  uploadDir = await mkdtemp(path.join(os.tmpdir(), "rh-upload-rules-gate-test-"));
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("UPLOAD_DIR", uploadDir);
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(uploadDir, { recursive: true, force: true });
});

async function uploadValidReport() {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(await makeDocx(DOCUMENT_XML))], "report.docx"));
  return uploadReport({ message: "" }, form);
}

function saveForm(body: string) {
  const form = new FormData();
  form.set("body", body);
  return saveRules({ status: "idle", message: "" }, form);
}

const renderHome = async () =>
  renderToStaticMarkup(await HomePage({ searchParams: Promise.resolve({}) }));

describe("a first-time user who never saved their rules", () => {
  it("is sent from /upload to /rules", async () => {
    await expect(UploadPage()).rejects.toThrow("redirect to /rules");
  });

  it("is refused by the upload action: no job, no file, nothing sent to Claude", async () => {
    const state = await uploadValidReport();

    expect(state.message).toBe(CHECK_RULES);
    expect(mocks.jobs).toEqual([]);
    expect(mocks.background).toBe(0);
    expect(await readdir(uploadDir)).toEqual([]);
    expect(log.mock.calls.flat().join("\n")).toBe("UPLOAD_REFUSED code=rules_not_saved");
  });

  it("sees the note and a link to /rules on the home page, not the upload form", async () => {
    const html = await renderHome();
    expect(html).toContain(CHECK_RULES);
    expect(html).toContain('href="/rules"');
    expect(html).not.toContain('type="file"');
  });

  it("sees the note and a 'Use these rules' button on /rules", async () => {
    const html = renderToStaticMarkup(await RulesPage());
    expect(html).toContain(CHECK_RULES);
    expect(html).toContain("Use these rules");
  });

  it("goes on to /upload after saving, and can upload from then on", async () => {
    await expect(saveForm(SAVED_RULES)).rejects.toThrow("redirect to /upload");
    expect(mocks.upserts).toHaveLength(1);

    await expect(uploadValidReport()).rejects.toThrow("redirect to /jobs/job1");
    expect(mocks.jobs).toHaveLength(1);
  });
});

describe("a user who has saved their rules", () => {
  beforeEach(() => {
    mocks.ruleSet = { body: SAVED_RULES };
  });

  it("can upload, and the job uses their saved rules", async () => {
    await expect(uploadValidReport()).rejects.toThrow("redirect to /jobs/job1");

    expect(mocks.jobs).toHaveLength(1);
    expect(mocks.jobs[0].rulesSnapshot).toBe(SAVED_RULES);
    expect(mocks.background).toBe(1);
    expect(await readdir(uploadDir)).toEqual(["job1.docx"]);
  });

  it("sees the upload form on /upload with their rules and an Edit rules link", async () => {
    const html = renderToStaticMarkup(await UploadPage());
    expect(html).toContain('type="file"');
    expect(html).toContain("Write &#x27;we&#x27; instead of the passive voice.");
    expect(html).toContain("Edit rules");
    expect(html).toContain('href="/rules"');
  });

  it("sees the upload form and their rules on the home page", async () => {
    const html = await renderHome();
    expect(html).toContain('type="file"');
    expect(html).toContain("Use British spelling.");
    expect(html).not.toContain(CHECK_RULES);
  });

  it("sees no note and a plain Save button on /rules", async () => {
    const html = renderToStaticMarkup(await RulesPage());
    expect(html).not.toContain(CHECK_RULES);
    expect(html).not.toContain("Use these rules");
    expect(html).toContain("Save");
  });

  it("stays on /rules after saving again", async () => {
    const state = await saveForm("- Use short sentences.");
    expect(state).toEqual({ status: "saved", message: "Saved" });
  });
});
