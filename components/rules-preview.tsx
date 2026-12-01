import Link from "next/link";
import { textLink } from "./ui";

const PREVIEW_LINES = 3;

// Shown above the upload form, so the user sees which rules the report
// will be edited with before uploading it.
export function RulesPreview({ body }: { body: string }) {
  const lines = body.split("\n").filter((line) => line.trim() !== "");
  const shown = lines.slice(0, PREVIEW_LINES);
  const more = lines.length > PREVIEW_LINES;

  return (
    <div className="mb-5 rounded-lg bg-surface px-4 py-3 text-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="font-medium">Rules in use</p>
        <Link href="/rules" className={textLink}>
          Edit rules
        </Link>
      </div>
      <ul className="mt-2 space-y-1 text-muted">
        {shown.map((line, i) => (
          <li key={i} className="break-words">
            {line}
          </li>
        ))}
        {more && <li aria-label="More rules not shown">…</li>}
      </ul>
    </div>
  );
}
