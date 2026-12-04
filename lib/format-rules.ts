// Tidies a user's style rules into one bullet-dot list before they are
// saved. Used by the save action (so stored rules are always tidy) and by
// the /rules form (so the box shows what was saved). No server-only code
// here, because the form runs in the browser.

export const BULLET = "• ";

// "1. Do X" or "2) Do X": left exactly as the user wrote it.
const NUMBERED = /^\s*\d+[.)]\s/;

// A bullet the user already typed: "- ", "* " or "•" (with or without a
// space), plus any spaces before it. A lone "-" or "*" counts too. Text
// pasted from Word or Google Docs can also use "·", "◦", "▪" or an en
// dash "–"; those count only when a space or tab follows, so they are
// not mistaken for part of a word. The letter "o" is not treated as a
// bullet, because it is also a normal letter.
const EXISTING_BULLET = /^\s*(?:[-*](?:\s+|$)|•\s*|[·◦▪–][ \t]+)/;

export function formatRules(text: string): string {
  const lines = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .flatMap((line) => {
      if (line.trim() === "") return [""]; // keep blank lines as gaps
      if (NUMBERED.test(line)) return [line];
      const rule = line.replace(EXISTING_BULLET, "").trim();
      // A bullet with nothing after it (e.g. left over from pressing
      // Enter) is dropped, so "• " alone still counts as empty rules.
      if (rule === "") return [];
      return [BULLET + rule];
    });

  // Drop blank lines at the very start and end.
  while (lines.length > 0 && lines[0] === "") lines.shift();
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines.join("\n");
}

// Characters that get no automatic bullet when typed first: a digit could
// start a numbered line ("1. Do X"), "-", "*" and "•" mean the user is
// typing a bullet already, and a space or line break isn't a rule yet.
// Saving still tidies these lines with formatRules.
const NO_AUTO_BULLET = /^[\s\d\-*•]/;

// Called on every change in the /rules box. When the box was empty and
// the user types the first character, returns the text with "• " in
// front. Otherwise returns `next` unchanged.
export function bulletFirstCharacter(previous: string, next: string): string {
  if (previous !== "" || next === "" || NO_AUTO_BULLET.test(next)) return next;
  return BULLET + next;
}
