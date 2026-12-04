import { describe, expect, it } from "vitest";
import { bulletFirstCharacter, formatRules } from "@/lib/format-rules";
import { DEFAULT_RULES } from "@/lib/default-rules";
import { buildSystemPrompt } from "@/lib/harmonize";

describe("formatRules (save-time formatting)", () => {
  it("turns '- ' and '* ' bullets into '• '", () => {
    expect(formatRules("- Be formal.\n* Use British spelling.")).toBe(
      "• Be formal.\n• Use British spelling.",
    );
  });

  it("adds '• ' to lines that have no bullet", () => {
    expect(formatRules("Be formal.\nUse British spelling.")).toBe(
      "• Be formal.\n• Use British spelling.",
    );
  });

  it("leaves lines that already start with '• ' alone", () => {
    expect(formatRules("• Be formal.")).toBe("• Be formal.");
  });

  it("adds the missing space after '•'", () => {
    expect(formatRules("•Be formal.")).toBe("• Be formal.");
  });

  it("drops spaces before a bullet", () => {
    expect(formatRules("   - Be formal.")).toBe("• Be formal.");
  });

  it("leaves numbered lines exactly as they are", () => {
    expect(formatRules("1. Do X\n2) Do Y\n10. Do Z")).toBe("1. Do X\n2) Do Y\n10. Do Z");
  });

  it("still bullets a line that only starts with a number", () => {
    expect(formatRules("2026 figures stay as they are.")).toBe(
      "• 2026 figures stay as they are.",
    );
  });

  it("does not treat a hyphen inside a word as a bullet", () => {
    expect(formatRules("-based wording is fine")).toBe("• -based wording is fine");
  });

  it("keeps blank lines between rules but drops them at the start and end", () => {
    expect(formatRules("\n\n- One\n\n  \n- Two\n\n")).toBe("• One\n\n\n• Two");
  });

  it("drops bullets with nothing after them", () => {
    expect(formatRules("• One\n• \n-\n*  ")).toBe("• One");
  });

  it("returns empty text when there are only empty bullets", () => {
    expect(formatRules("• ")).toBe("");
    expect(formatRules("  \n• \n")).toBe("");
  });

  it("turns Windows line breaks into plain \\n", () => {
    expect(formatRules("- One\r\n- Two")).toBe("• One\n• Two");
  });

  it("leaves the default rules unchanged", () => {
    expect(formatRules(DEFAULT_RULES)).toBe(DEFAULT_RULES);
  });

  it("turns ·, ◦, ▪ and – followed by a space or tab into '• '", () => {
    expect(formatRules("· One\n◦\tTwo\n▪ Three\n– Four")).toBe(
      "• One\n• Two\n• Three\n• Four",
    );
  });

  it("does not treat ·, ◦, ▪, – or 'o' without a space or tab as a bullet", () => {
    expect(formatRules("–5% is fine")).toBe("• –5% is fine");
    expect(formatRules("o\tKeep the letter o")).toBe("• o\tKeep the letter o");
  });
});

describe("formatting pasted text", () => {
  it("turns a mixed block pasted from another document into a clean list", () => {
    const pasted =
      "\r\n" +
      "•\tUse short sentences.\r\n" +
      "· Prefer active voice.\r\n" +
      "- Use British spelling.\r\n" +
      "* Avoid jargon.\r\n" +
      "Put the main finding first.\r\n" +
      "\r\n" +
      "1. Keep this numbered line.\r\n" +
      "▪ \r\n";
    expect(formatRules(pasted)).toBe(
      "• Use short sentences.\n" +
        "• Prefer active voice.\n" +
        "• Use British spelling.\n" +
        "• Avoid jargon.\n" +
        "• Put the main finding first.\n" +
        "\n" +
        "1. Keep this numbered line.",
    );
  });
});

describe("bulletFirstCharacter (typing into an empty box)", () => {
  it("adds '• ' when the first character is typed into an empty box", () => {
    expect(bulletFirstCharacter("", "U")).toBe("• U");
  });

  it("does nothing once the box has text", () => {
    expect(bulletFirstCharacter("• U", "• Us")).toBe("• Us");
    expect(bulletFirstCharacter("Use", "User")).toBe("User");
  });

  it("adds no bullet when the first character is a digit, -, *, • or a space", () => {
    for (const first of ["1", "-", "*", "•", " ", "\n"]) {
      expect(bulletFirstCharacter("", first)).toBe(first);
    }
  });

  it("does nothing when the box stays empty", () => {
    expect(bulletFirstCharacter("", "")).toBe("");
  });
});

describe("bullet-dot rules sent to Claude", () => {
  it("are put into the prompt exactly as saved", () => {
    const rules = formatRules("- Be formal.\nUse British spelling.");
    const prompt = buildSystemPrompt(rules);
    expect(prompt).toContain(
      "<style_rules>\n• Be formal.\n• Use British spelling.\n</style_rules>",
    );
  });
});
