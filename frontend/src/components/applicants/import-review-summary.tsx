import { AlertTriangle, CheckCircle2 } from "lucide-react";

interface ImportReviewSummaryProps {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  acknowledged: boolean;
  onAcknowledgedChange: (acknowledged: boolean) => void;
}

export function ImportReviewSummary({
  totalRows,
  validRows,
  invalidRows,
  duplicateRows,
  acknowledged,
  onAcknowledgedChange,
}: ImportReviewSummaryProps) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-border/70 bg-muted/30 p-4 text-center">
          <p className="text-xs font-medium text-muted-foreground">
            จำนวนทั้งหมดในไฟล์
          </p>
          <p className="mt-0.5 font-mono text-2xl font-extrabold text-foreground">
            {totalRows}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-center">
          <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ผ่านเกณฑ์ (Valid)
          </p>
          <p className="mt-0.5 font-mono text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {validRows}
          </p>
        </div>

        <div
          className={`rounded-xl border p-4 text-center ${
            invalidRows > 0
              ? "border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400"
              : "border-border/50 bg-muted/20 text-muted-foreground"
          }`}
        >
          <p
            className={`flex items-center justify-center gap-1.5 text-xs font-semibold ${
              invalidRows > 0
                ? "text-rose-700 dark:text-rose-400"
                : "text-muted-foreground"
            }`}
          >
            <AlertTriangle
              className={`h-3.5 w-3.5 ${
                invalidRows > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-muted-foreground"
              }`}
            />
            ไม่ผ่านเกณฑ์ (Invalid)
          </p>
          <p className="mt-0.5 font-mono text-2xl font-extrabold">
            {invalidRows}
          </p>
        </div>
      </div>

      {duplicateRows > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1">
            <p className="text-sm font-semibold">
              พบแถวที่มีรหัสนักศึกษาซ้ำ {duplicateRows} แถว
            </p>
            <p className="text-xs leading-relaxed">
              แถวที่ซ้ำจะไม่ถูกนำเข้า กรุณาตรวจสอบรายละเอียดในรายการข้อผิดพลาด
            </p>
          </div>
        </div>
      )}

      {invalidRows > 0 && (
        <div>
          <label className="flex cursor-pointer select-none items-start gap-2.5 rounded-xl border border-border/80 bg-muted/30 p-3.5 transition hover:bg-muted/40">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => onAcknowledgedChange(event.target.checked)}
              className="mt-0.5 h-4 w-4 cursor-pointer rounded border-border text-primary focus:ring-primary"
            />
            <span className="text-xs font-medium leading-relaxed text-foreground">
              รับทราบว่ามีข้อมูลไม่ผ่านเกณฑ์จำนวน{" "}
              <strong className="font-mono text-rose-600 dark:text-rose-400">
                {invalidRows}
              </strong>{" "}
              แถว ซึ่งจะไม่ถูกนำเข้า และยืนยันนำเข้าเฉพาะ {validRows}{" "}
              แถวที่ผ่านเกณฑ์
            </span>
          </label>
          {!acknowledged && validRows > 0 && (
            <p className="mt-2 text-xs text-muted-foreground" role="status">
              กรุณาติ๊กช่องรับทราบเพื่อเปิดใช้งานปุ่มยืนยันนำเข้า
            </p>
          )}
        </div>
      )}

      {validRows === 0 && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-xs text-rose-700 dark:text-rose-400"
        >
          ไม่มีแถวที่ผ่านเกณฑ์ จึงไม่สามารถยืนยันนำเข้าได้
        </p>
      )}
    </div>
  );
}
