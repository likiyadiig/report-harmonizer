"use client";

import { useActionState, useState } from "react";
import { saveRules, type SaveRulesState } from "./actions";
import { EXAMPLE_RULES, MAX_RULES_LENGTH } from "@/lib/default-rules";
import { input, primaryButton, secondaryButton } from "@/components/ui";

const initialState: SaveRulesState = { status: "idle", message: "" };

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

  const length = body.replace(/\r\n/g, "\n").length;
  const tooLong = length > MAX_RULES_LENGTH;
  const showSaved = state.status === "saved" && savedBody === body;

  return (
    <form
      action={(formData) => {
        setSavedBody(body);
        return formAction(formData);
      }}
      className="flex flex-col gap-3"
    >
      <label htmlFor="body" className="font-medium">
        Style rules
      </label>
      <textarea
        id="body"
        name="body"
        rows={14}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className={`${input} font-mono text-sm`}
      />
      <p className={`text-sm ${tooLong ? "text-red-700" : "text-muted"}`}>
        {length.toLocaleString("en-US")} / {MAX_RULES_LENGTH.toLocaleString("en-US")} characters
      </p>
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
                    current.trim() === "" ? `- ${rule}` : `${current.replace(/\s+$/, "")}\n- ${rule}`,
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
