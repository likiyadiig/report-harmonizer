"use client";

import { useActionState, useLayoutEffect, useRef, useState } from "react";
import { saveRules, type SaveRulesState } from "./actions";
import { DEFAULT_RULES, EXAMPLE_RULES, MAX_RULES_LENGTH } from "@/lib/default-rules";
import { BULLET, bulletFirstCharacter, formatRules } from "@/lib/format-rules";
import { primaryButton, secondaryButton } from "@/components/ui";

const initialState: SaveRulesState = { status: "idle", message: "" };

// Its own look rather than the shared `input`, so this box stands out on
// the page: an accent border and a light accent fill. While typing it
// turns white with a full accent border and a soft accent ring, which
// replaces the site-wide focus outline for this one box.
const rulesBox =
  "w-full rounded-lg border-2 border-accent/50 bg-accent-soft/60 px-3 py-2 font-mono text-sm text-ink placeholder:text-muted transition-colors hover:border-accent focus-visible:border-accent focus-visible:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25";

// firstTime: the user has never saved. The button then reads "Use these
// rules", and saving goes on to /upload.
export function RulesForm({
  initialBody,
  firstTime,
}: {
  initialBody: string;
  firstTime: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveRules, initialState);
  // Controlled, so the text survives React resetting the form after a save.
  const [body, setBody] = useState(initialBody);
  // Hide "Saved" once the text changes again.
  const [savedBody, setSavedBody] = useState<string | null>(null);

  // After Enter changes the text, React re-renders the box and the cursor
  // would jump to the end. This remembers where it should go instead.
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const caretRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caretRef.current !== null && boxRef.current) {
      boxRef.current.setSelectionRange(caretRef.current, caretRef.current);
      caretRef.current = null;
    }
  }, [body]);

  // Enter starts the next line with "• ". On a line that is only an empty
  // "• ", Enter removes that bullet instead, like lists in Word. Shift+Enter
  // and typing in a language input method keep the browser's own Enter.
  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.nativeEvent.isComposing) return;
    e.preventDefault();

    const { value, selectionStart: start, selectionEnd: end } = e.currentTarget;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const nextBreak = value.indexOf("\n", end);
    const lineEnd = nextBreak === -1 ? value.length : nextBreak;
    const line = value.slice(lineStart, lineEnd);

    if (start === end && line.trim() === BULLET.trim()) {
      caretRef.current = lineStart;
      setBody(value.slice(0, lineStart) + value.slice(lineEnd));
      return;
    }

    const insert = `\n${BULLET}`;
    caretRef.current = start + insert.length;
    setBody(value.slice(0, start) + insert + value.slice(end));
  }

  // Typing the first character into an empty box starts the line with
  // "• " (see bulletFirstCharacter for the characters that don't).
  // Skipped while a language input method is still composing a character.
  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const next = e.target.value;
    const composing = (e.nativeEvent as InputEvent).isComposing;
    const bulleted = composing ? next : bulletFirstCharacter(body, next);
    if (bulleted !== next) caretRef.current = bulleted.length;
    setBody(bulleted);
  }

  // Pasting into an empty box, or over the whole text after select-all,
  // puts in the pasted text already formatted as a bullet list. Any other
  // paste is left to the browser.
  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const box = e.currentTarget;
    const { value, selectionStart: start, selectionEnd: end } = box;
    const replacesAll = value.trim() === "" || (start === 0 && end === value.length);
    if (!replacesAll) return;
    const pasted = e.clipboardData.getData("text/plain");
    if (pasted === "") return; // e.g. an image: let the browser handle it
    e.preventDefault();

    const formatted = formatRules(pasted);
    if (formatted === value) {
      // Same text as before: React won't re-render, so move the cursor here.
      box.setSelectionRange(formatted.length, formatted.length);
      return;
    }
    caretRef.current = formatted.length;
    setBody(formatted);
  }

  const length = body.replace(/\r\n/g, "\n").length;
  const tooLong = length > MAX_RULES_LENGTH;
  const showSaved = state.status === "saved" && savedBody === body;

  return (
    <form
      action={(formData) => {
        // Show the tidied bullet list in the box, and send exactly that.
        // The save action formats again on the server, so this is only so
        // the user sees what gets stored.
        const formatted = formatRules(body);
        formData.set("body", formatted);
        setBody(formatted);
        setSavedBody(formatted);
        return formAction(formData);
      }}
      className="flex flex-col gap-3"
    >
      <label htmlFor="body" className="font-medium">
        Style rules
      </label>
      <p id="body-hint" className="text-sm text-muted">
        This box is yours. Write your own rules in plain words, change any
        line, or delete the ones you don&apos;t want. Or add an example below.
      </p>
      <textarea
        ref={boxRef}
        id="body"
        name="body"
        rows={14}
        value={body}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        aria-describedby="body-hint"
        className={rulesBox}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm ${tooLong ? "text-red-700" : "text-muted"}`}>
          {length.toLocaleString("en-US")} / {MAX_RULES_LENGTH.toLocaleString("en-US")} characters
        </p>
        {/* type="button" so it never submits the form. It only puts the
            default rules back in the text box; nothing is saved. */}
        <button
          type="button"
          onClick={() => setBody(DEFAULT_RULES)}
          className={secondaryButton}
        >
          Reset to default rules
        </button>
      </div>
      <div>
        <p className="text-sm font-medium">Examples you can add</p>
        <ul className="mt-2 flex flex-col gap-2">
          {EXAMPLE_RULES.map((rule) => (
            <li key={rule} className="flex items-center justify-between gap-3 text-sm">
              <span>{rule}</span>
              {/* Adds the rule to the text box only. Nothing is saved until
                  the user presses the button below. */}
              <button
                type="button"
                aria-label={`Add "${rule}"`}
                onClick={() =>
                  setBody((current) =>
                    current.trim() === ""
                      ? `${BULLET}${rule}`
                      : `${current.replace(/\s+$/, "")}\n${BULLET}${rule}`,
                  )
                }
                className={`${secondaryButton} shrink-0`}
              >
                Add
              </button>
            </li>
          ))}
        </ul>
      </div>
      <button
        type="submit"
        disabled={pending}
        className={`${primaryButton} sm:self-start`}
      >
        {pending ? "Saving…" : firstTime ? "Use these rules" : "Save"}
      </button>
      <p aria-live="polite" className="text-sm">
        {state.status === "error" && (
          <span className="text-red-700">{state.message}</span>
        )}
        {showSaved && <span className="text-green-700">{state.message}</span>}
      </p>
    </form>
  );
}
