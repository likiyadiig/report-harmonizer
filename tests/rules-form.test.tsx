import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RulesForm } from "@/app/rules/rules-form";
import { DEFAULT_RULES } from "@/lib/default-rules";

// The real save action needs a database. The form only needs something
// to call, and these tests never submit it.
vi.mock("@/app/rules/actions", () => ({
  saveRules: async () => ({ status: "idle", message: "" }),
}));

// renderToStaticMarkup escapes apostrophes and quotes, so compare against
// escaped text.
function escape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

const HINT =
  "This box is yours. Write your own rules in plain words, change any line, or delete the ones you don't want. Or add an example below.";

describe("RulesForm", () => {
  const html = renderToStaticMarkup(
    <RulesForm initialBody="- My own rule" firstTime={false} />,
  );
  // Collapse the line breaks JSX keeps inside long text.
  const flat = html.replace(/\s+/g, " ");

  it("shows the hint directly above the text box", () => {
    const hintAt = flat.indexOf(escape(HINT));
    const boxAt = flat.indexOf("<textarea");
    expect(hintAt).toBeGreaterThan(-1);
    expect(hintAt).toBeLessThan(boxAt);
    // Nothing else sits between the hint and the box.
    expect(flat.slice(hintAt + escape(HINT).length, boxAt)).toBe("</p>");
  });

  it("has a Reset button that cannot submit (save) the form", () => {
    const button = flat.match(/<button[^>]*>Reset to default rules<\/button>/);
    expect(button).not.toBeNull();
    expect(button![0]).toContain('type="button"');
  });

  it("shows the user's own rules, not the defaults, until Reset is pressed", () => {
    expect(flat).toContain(">- My own rule</textarea>");
    expect(html).not.toContain(escape(DEFAULT_RULES));
  });
});
