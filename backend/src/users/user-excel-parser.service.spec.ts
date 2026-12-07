import * as ExcelJS from 'exceljs';
import { HttpStatus } from '@nestjs/common';
import { UserExcelParserService } from './user-excel-parser.service';

describe('UserExcelParserService', () => {
  let service: UserExcelParserService;

  beforeEach(() => {
    service = new UserExcelParserService();
  });

  async function buildWorkbookBuffer(rows: unknown[][]): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Users');
    for (const row of rows) {
      sheet.addRow(row);
    }
    const buf = await workbook.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  it('parses valid Thai/English headers and normalizes email', async () => {
    const buffer = await buildWorkbookBuffer([
      ['1. ชื่อ-นามสกุล', '2. Email', '3. Password'],
      ['ผศ.ดร. อนันต์ วงศ์สุวรรณ', 'ANAN.W@KKU.AC.TH', 'Kku@2026Pass'],
      ['อ.ดร. กัญญา รัตนโชติ', 'kanya@kku.ac.th', '12345678'],
    ]);

    const result = await service.parseUsersExcel(buffer);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      rowNumber: 2,
      name: 'ผศ.ดร. อนันต์ วงศ์สุวรรณ',
      email: 'anan.w@kku.ac.th',
      isValid: true,
      errors: [],
    });
    expect(result[1].isValid).toBe(true);
  });

  it('flags duplicate email in file, invalid email, and short password', async () => {
    const buffer = await buildWorkbookBuffer([
      ['ชื่อ-นามสกุล', 'Email', 'Password'],
      ['User One', 'dup@kku.ac.th', 'ValidPass123'],
      ['User Two', 'DUP@kku.ac.th', 'ValidPass123'],
      ['User Three', 'not-an-email', '123'],
    ]);

    const result = await service.parseUsersExcel(buffer);
    expect(result[0].isValid).toBe(true);
    expect(result[1].isValid).toBe(false);
    expect(result[1].errors).toContain('Email ซ้ำกันภายในไฟล์');
    expect(result[2].isValid).toBe(false);
    expect(result[2].errors).toContain('รูปแบบ Email ไม่ถูกต้อง');
    expect(result[2].errors).toContain('Password ต้องมีอย่างน้อย 8 ตัวอักษร');
  });

  it('throws 422 when required headers are missing', async () => {
    const buffer = await buildWorkbookBuffer([
      ['Fullname', 'Phone'],
      ['Test User', '0812345678'],
    ]);

    await expect(service.parseUsersExcel(buffer)).rejects.toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
    });
  });

  it('generates a valid Excel template buffer', async () => {
    const buf = await service.generateTemplateBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buf as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    expect(sheet.getRow(1).getCell(1).value).toBe('ชื่อ-นามสกุล');
    expect(sheet.getRow(1).getCell(2).value).toBe('Email');
    expect(sheet.getRow(1).getCell(3).value).toBe('Password');
  });
});
