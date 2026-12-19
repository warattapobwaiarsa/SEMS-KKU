const IMPORT_RULE_CODE_PATTERN = /\s*\((?:ตามกฎ\s+)?BR-IMP-\d+\)/g;

export function stripImportRuleCodes(message: string): string {
  return message.replace(IMPORT_RULE_CODE_PATTERN, "");
}
