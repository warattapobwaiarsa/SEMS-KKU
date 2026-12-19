import {
  ExcelParserService,
  isValidStudyYear,
  normalizeApplicantPhone,
  parseApplicantGpa,
} from './excel-parser.service';
import * as ExcelJS from 'exceljs';

describe('normalizeApplicantPhone', () => {
  it.each([
    ['081234567', '081234567'],
    ['81234567', '081234567'],
    ['812345678', '0812345678'],
    ['0812345678', '0812345678'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeApplicantPhone(input)).toBe(expected);
  });

  it('removes spaces and hyphens before validation', () => {
    expect(normalizeApplicantPhone('081-234-5678')).toBe('0812345678');
  });

  it('does not invent a prefix for malformed non-numeric input', () => {
    expect(normalizeApplicantPhone('abc')).toBe('abc');
  });

  it('normalizes GPA to two decimal places and rejects out-of-range values', () => {
    expect(parseApplicantGpa('3.5')).toBe(3.5);
    expect(parseApplicantGpa('4.01')).toBeNull();
    expect(parseApplicantGpa('-0.1')).toBeNull();
  });

  it.each([1, 2, 3, 4, 5, 6])('accepts study year %i', (year) => {
    expect(isValidStudyYear(String(year))).toBe(true);
  });

  it.each([0, 7, 1.5, -1])('rejects study year %i', (year) => {
    expect(isValidStudyYear(String(year))).toBe(false);
  });
});

describe('ExcelParserService.parseBuffer', () => {
  const headers = [
    'รหัสนักศึกษา',
    'คำนำหน้า',
    'ชื่อ',
    'สกุล',
    'คณะ',
    'สาขา',
    'ชั้นปี',
    'GPA',
    'โทรศัพท์',
    'อีเมล',
    'CITIZENID',
  ];
  const citizenId = () => {
    const firstTwelveDigits = '123456789012';
    const sum = Array.from(firstTwelveDigits).reduce(
      (total, digit, index) => total + Number(digit) * (13 - index),
      0,
    );
    return `${firstTwelveDigits}${(11 - (sum % 11)) % 10}`;
  };

  async function makeWorkbook(rows: Array<Array<string | number>>) {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Data');
    sheet.addRow(headers);
    rows.forEach((row) => sheet.addRow(row));
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  it('parses valid rows, normalizes phone, and returns accurate counts', async () => {
    const parser = new ExcelParserService();
    const buffer = await makeWorkbook([
      [
        '66000001',
        'นาย',
        'Test',
        'Student',
        'Engineering',
        'Computer',
        1,
        3.5,
        '812345678',
        'student@example.test',
        citizenId(),
      ],
      [
        '66000002',
        'นางสาว',
        'Invalid',
        'Gpa',
        'Engineering',
        'Computer',
        7,
        4.1,
        '12345',
        'invalid@example.test',
        citizenId(),
      ],
    ]);

    const result = await parser.parseBuffer(buffer);

    expect(result).toMatchObject({
      totalRows: 2,
      validRows: 1,
      invalidRows: 1,
    });
    expect(result.validApplicants[0].phone).toBe('0812345678');
    expect(result.previewRows[0].maskedCitizenId).not.toContain(citizenId());
    expect(result.invalidRowsDetails[0].errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('ชั้นปีต้องเป็นจำนวนเต็ม 1–6'),
        expect.stringContaining('GPA ต้องอยู่ในช่วง 0.00–4.00'),
      ]),
    );
  });

  it('marks duplicate student codes invalid in the same file', async () => {
    const parser = new ExcelParserService();
    const validRow = [
      '66000001',
      'นาย',
      'Test',
      'Student',
      'Engineering',
      'Computer',
      1,
      3.5,
      '0812345678',
      'student@example.test',
      citizenId(),
    ];

    const result = await parser.parseBuffer(
      await makeWorkbook([validRow, validRow, validRow]),
    );

    expect(result.validRows).toBe(1);
    expect(result.invalidRows).toBe(2);
    expect(result.duplicateRows).toBe(2);
    expect(result.invalidRowsDetails[0].errors.join(' ')).toContain(
      'ซ้ำกันภายในไฟล์เดียวกัน',
    );
  });

  it('masks invalid citizen IDs in validation errors', async () => {
    const parser = new ExcelParserService();
    const result = await parser.parseBuffer(
      await makeWorkbook([
        [
          '66000003',
          'นาย',
          'Test',
          'Student',
          'Engineering',
          'Computer',
          1,
          3.5,
          '0812345678',
          'student@example.test',
          '1234567890123',
        ],
      ]),
    );

    expect(result.invalidRowsDetails[0].errors.join(' ')).not.toContain(
      '1234567890123',
    );
    expect(result.invalidRowsDetails[0].errors.join(' ')).toContain(
      'xxxx-xxxx-0123',
    );
  });

  it('rejects missing required columns with a specific error code', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Data');
    sheet.addRow(['รหัสนักศึกษา', 'ชื่อ']);
    const parser = new ExcelParserService();

    await expect(
      parser.parseBuffer(Buffer.from(await workbook.xlsx.writeBuffer())),
    ).rejects.toMatchObject({
      errorCode: 'EXCEL_MISSING_SHEET_OR_COLUMNS',
    });
  });

  it('rejects malformed workbooks', async () => {
    const parser = new ExcelParserService();

    await expect(
      parser.parseBuffer(Buffer.from('not an xlsx')),
    ).rejects.toMatchObject({
      errorCode: 'INVALID_EXCEL_FILE',
    });
  });
});
