import type { ExcelPreviewRow } from "@/types/applicants";
import { stripImportRuleCodes } from "@/lib/import-error-message";

interface ImportInvalidRowsProps {
  rows: ExcelPreviewRow[];
}

export function ImportInvalidRows({ rows }: ImportInvalidRowsProps) {
  if (rows.length === 0) return null;

  return (
    <div className="divide-y divide-border/40">
      {rows.map((row) => (
        <div
          key={row.rowNumber}
          className="flex items-start gap-3 bg-rose-500/5 p-3.5 text-xs"
        >
          <span className="shrink-0 rounded border border-rose-500/20 bg-rose-500/10 px-2 py-0.5 font-mono font-bold text-rose-700 dark:text-rose-400">
            แถว {row.rowNumber}
          </span>
          <div className="space-y-1">
            {row.studentCode && (
              <p className="font-bold text-foreground">
                รหัส: <span className="font-mono">{row.studentCode}</span> (
                {row.firstName || "-"} {row.lastName || "-"})
              </p>
            )}
            <ul className="list-inside list-disc space-y-0.5 text-rose-700 dark:text-rose-400">
              {row.errors.map((error, index) => (
                <li key={`${row.rowNumber}-${index}`}>
                  {stripImportRuleCodes(error)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ))}
    </div>
  );
}
