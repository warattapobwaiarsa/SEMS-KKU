import { readFileSync } from 'fs';
import { resolve } from 'path';
import { UserExcelParserService } from './user-excel-parser.service';

const SAMPLE_PATH = resolve(
  __dirname,
  '../../../docs/06-data/evaluators-import-sample.xlsx',
);

describe('UserExcelParserService evaluator import sample', () => {
  const parser = new UserExcelParserService();

  it('accepts the sample headers and all 5 evaluator rows', async () => {
    const buffer = readFileSync(SAMPLE_PATH);
    const rows = await parser.parseUsersExcel(buffer);

    expect(rows).toHaveLength(5);
    expect(rows.every((row) => row.isValid)).toBe(true);
    expect(rows.map((row) => row.email)).toEqual([
      'anan.w@kku.ac.th',
      'kanya.r@kku.ac.th',
      'thanakorn.s@kku.ac.th',
      'piyanuch.c@kku.ac.th',
      'theerapong.m@kku.ac.th',
    ]);
  });
});
