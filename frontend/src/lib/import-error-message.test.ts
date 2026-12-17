import { describe, expect, it } from "vitest";
import { stripImportRuleCodes } from "./import-error-message";

describe("stripImportRuleCodes", () => {
  it.each([
    ["รหัสนักศึกษาซ้ำกัน (BR-IMP-08)", "รหัสนักศึกษาซ้ำกัน"],
    ["ไฟล์ไม่ถูกต้อง (ตามกฎ BR-IMP-02)", "ไฟล์ไม่ถูกต้อง"],
  ])("removes rule references from %s", (message, expected) => {
    expect(stripImportRuleCodes(message)).toBe(expected);
  });
});
