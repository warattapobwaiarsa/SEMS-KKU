import { Test, TestingModule } from '@nestjs/testing';
import { ExcelParserService } from './excel-parser.service';
import * as ExcelJS from 'exceljs';
import * as fs from 'fs';
import * as path from 'path';

const SAMPLE_FILE_PATH = path.resolve(
  __dirname,
  '../../../docs/06-data/new-import-data-sample.xlsx',
);

async function loadSampleWorkbook(): Promise<{
  wb: ExcelJS.Workbook;
  sheet: ExcelJS.Worksheet;
}> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(SAMPLE_FILE_PATH);
  const sheet = wb.getWorksheet('Data');
  expect(sheet).toBeDefined();
  return { wb, sheet: sheet! };
}

describe('ExcelParserService', () => {
  let service: ExcelParserService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ExcelParserService],
    }).compile();

    service = module.get<ExcelParserService>(ExcelParserService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should correctly parse the sample Excel file (header row 1, data starting row 2)', async () => {
    expect(fs.existsSync(SAMPLE_FILE_PATH)).toBe(true);

    const buffer = fs.readFileSync(SAMPLE_FILE_PATH);
    const result = await service.parseBuffer(buffer);

    expect(result.totalRows).toBe(5);
    expect(result.validRows).toBe(5);
    expect(result.invalidRows).toBe(0);
    expect(result.previewRows.length).toBe(5);

    // Verify first applicant row (row 2)
    const first = result.validApplicants[0];
    expect(first.rowNumber).toBe(2);
    expect(first.studentCode).toBe('663040001-2');
    expect(first.phone).toBe('0812345671'); // (BR-IMP-08)
    expect(first.gpa).toBe(3.25);
    expect(first.rawCitizenId).toBe('1409900123454');
    expect(first.maskedCitizenId).toBe('1-4099-XXXXX-XX-4'); // BR-PDP-03: เปิดเผยหลักที่ 1, 2-5 และ 13
    expect(first.supportingInfo.accommodationMapUrl).toBe(
      'https://www.google.com/maps?q=16.478950,102.825630',
    );
  });

  it('should fallback to the first sheet when "Data" sheet is absent', async () => {
    const { wb, sheet } = await loadSampleWorkbook();
    sheet.name = 'Form Responses 1';

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));

    expect(result.totalRows).toBe(5);
    expect(result.validRows).toBe(5);
    expect(result.invalidRows).toBe(0);
  });

  it('should prefer "Data" sheet over the first sheet when multiple sheets exist', async () => {
    const { wb, sheet } = await loadSampleWorkbook();
    // Add another sheet and move it before "Data"
    const summarySheet = wb.addWorksheet('Summary');
    summarySheet.addRow(['Summary Only']);
    summarySheet.orderNo = 0;
    sheet.orderNo = 1;

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));

    expect(result.totalRows).toBe(5);
    expect(result.validRows).toBe(5);
  });

  it('should reject file when first sheet has no mandatory columns (BR-IMP-19)', async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('OtherSheet');
    const buffer = await wb.xlsx.writeBuffer();

    await expect(service.parseBuffer(Buffer.from(buffer))).rejects.toThrow();
  });

  it('should support legacy template with header on row 2 and data starting on row 3', async () => {
    const { wb, sheet } = await loadSampleWorkbook();
    // Insert a column-number row at row 1, shifting header to row 2 and data to row 3
    sheet.spliceRows(1, 0, [1, 2, 3, 4, 5]);

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));

    expect(result.totalRows).toBe(5);
    expect(result.validRows).toBe(5);
    expect(result.validApplicants[0].rowNumber).toBe(3);
    expect(result.validApplicants[0].studentCode).toBe('663040001-2');
  });

  it('should flag duplicate student codes in file (BR-IMP-04)', async () => {
    const { wb, sheet } = await loadSampleWorkbook();

    // Duplicate student code from row 2 into row 3
    const code = sheet.getRow(2).getCell(2).value as string;
    sheet.getRow(3).getCell(2).value = code;

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));

    expect(result.validRows).toBe(4);
    expect(result.invalidRows).toBe(1);
    expect(result.invalidRowsDetails[0].errors[0]).toContain(
      'ซ้ำกันภายในไฟล์เดียวกัน',
    );
  });

  it('should flag invalid GPA > 4.00 (BR-IMP-05)', async () => {
    const { wb, sheet } = await loadSampleWorkbook();

    sheet.getRow(2).getCell(10).value = 4.5; // Col 10 is GPA

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));

    expect(result.invalidRows).toBeGreaterThanOrEqual(1);
    const err = result.invalidRowsDetails.find((d) => d.rowNumber === 2);
    expect(err).toBeDefined();
    expect(err?.errors.some((e) => e.includes('GPA'))).toBe(true);
  });

  it('should stop reading when encountering ending star row (*) (BR-IMP-18)', async () => {
    const { wb, sheet } = await loadSampleWorkbook();

    // Insert ending star row at row 4 (should only parse row 2 and 3)
    sheet.getRow(4).getCell(1).value = '*';
    for (let c = 2; c <= 38; c++) {
      sheet.getRow(4).getCell(c).value = null;
    }

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));

    // Rows 2 and 3 parsed, stopped at row 4
    expect(result.validRows).toBe(2);
    expect(result.invalidRows).toBe(0);
    expect(result.totalRows).toBe(2);
  });

  it('should trim and normalize NBSP / zero-width whitespace from cell values', async () => {
    const { wb, sheet } = await loadSampleWorkbook();

    // Add non-breaking space \u00A0 and zero-width space \u200B to studentCode in row 2
    sheet.getRow(2).getCell(2).value = '\u00A0663040001-2\u200B';

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));

    const first = result.validApplicants.find((a) => a.rowNumber === 2);
    expect(first).toBeDefined();
    expect(first?.studentCode).toBe('663040001-2');
  });

  it('should accept studyYear up to 6 (supporting 5-6 year KKU programs)', async () => {
    const { wb, sheet } = await loadSampleWorkbook();

    sheet.getRow(2).getCell(8).value = 6; // Medicine/Pharmacy 6th year

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));
    const app = result.validApplicants.find((a) => a.rowNumber === 2);
    expect(app).toBeDefined();
    expect(app?.studyYear).toBe(6);
  });

  it('should accept 9-digit landline phone numbers (e.g. Khon Kaen 043-xxx-xxx)', async () => {
    const { wb, sheet } = await loadSampleWorkbook();

    sheet.getRow(2).getCell(11).value = '043202123'; // 9 digits Khon Kaen landline

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));
    const app = result.validApplicants.find((a) => a.rowNumber === 2);
    expect(app).toBeDefined();
    expect(app?.phone).toBe('043202123');
  });

  it('should mask citizen ID in error message when checksum fails (PDPA compliance)', async () => {
    const { wb, sheet } = await loadSampleWorkbook();

    sheet.getRow(2).getCell(38).value = '1409900123459'; // Bad checksum, ends with 459

    const buffer = await wb.xlsx.writeBuffer();
    const result = await service.parseBuffer(Buffer.from(buffer));
    expect(result.invalidRows).toBeGreaterThanOrEqual(1);

    const detail = result.invalidRowsDetails.find((d) => d.rowNumber === 2);
    expect(detail).toBeDefined();
    const citizenError = detail?.errors.find((e) =>
      e.includes('เลขบัตรประชาชนไม่ถูกต้อง'),
    );
    expect(citizenError).toBeDefined();
    expect(citizenError).toContain('xxxx-xxxx-3459');
    expect(citizenError).not.toContain('1409900123459');
  });
});
