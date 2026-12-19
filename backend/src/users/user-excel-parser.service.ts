import { HttpStatus, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { BusinessException } from '../common/http-exception.filter';

export interface ParsedUserRow {
  rowNumber: number;
  name: string;
  email: string;
  isValid: boolean;
  errors: string[];
}

const MAX_IMPORT_ROWS = 500;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class UserExcelParserService {
  private extractCellText(value: ExcelJS.CellValue): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value).trim();
    }
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (typeof value === 'object') {
      if ('text' in value && typeof value.text === 'string') {
        return value.text.trim();
      }
      if ('richText' in value && Array.isArray(value.richText)) {
        return value.richText
          .map((part) => part.text || '')
          .join('')
          .trim();
      }
      if (
        'result' in value &&
        (typeof value.result === 'string' ||
          typeof value.result === 'number' ||
          typeof value.result === 'boolean')
      ) {
        return String(value.result).trim();
      }
    }
    return '';
  }

  private normalizeHeader(raw: string): string {
    return raw
      .toLowerCase()
      .replace(/^\d+\.\s*/, '')
      .replace(/[\s_-]+/g, '');
  }

  private findColumnIndexes(headerRow: ExcelJS.Row): {
    nameCol: number;
    emailCol: number;
  } {
    let nameCol = -1;
    let emailCol = -1;

    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const normalized = this.normalizeHeader(this.extractCellText(cell.value));
      if (!normalized) return;

      if (
        nameCol === -1 &&
        (normalized.includes('ชื่อ') ||
          normalized === 'name' ||
          normalized === 'fullname')
      ) {
        nameCol = colNumber;
      } else if (
        emailCol === -1 &&
        (normalized.includes('email') || normalized.includes('อีเมล'))
      ) {
        emailCol = colNumber;
      }
    });

    if (nameCol === -1 || emailCol === -1) {
      throw new BusinessException({
        errorCode: 'INVALID_EXCEL_HEADERS',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'หัวตารางไฟล์ Excel ต้องมีคอลัมน์ "ชื่อ-นามสกุล" และ "Email"',
      });
    }

    return { nameCol, emailCol };
  }

  async parseUsersExcel(buffer: Buffer): Promise<ParsedUserRow[]> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new BusinessException({
        errorCode: 'INVALID_EXCEL_FILE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message:
          'ไม่สามารถอ่านไฟล์ Excel ได้ กรุณาตรวจสอบว่าเป็นไฟล์ .xlsx ที่ถูกต้อง',
      });
    }

    const worksheet = workbook.worksheets[0];
    if (!worksheet || worksheet.rowCount < 2) {
      throw new BusinessException({
        errorCode: 'EMPTY_EXCEL_FILE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ไม่พบข้อมูลผู้ใช้งานในไฟล์ Excel',
      });
    }

    const headerRow = worksheet.getRow(1);
    const { nameCol, emailCol } = this.findColumnIndexes(headerRow);

    const parsedRows: ParsedUserRow[] = [];
    const seenEmails = new Set<string>();

    for (let r = 2; r <= worksheet.rowCount; r++) {
      const row = worksheet.getRow(r);
      const name = this.extractCellText(row.getCell(nameCol).value);
      const rawEmail = this.extractCellText(row.getCell(emailCol).value);
      const email = rawEmail.toLowerCase();

      if (!name && !email) {
        continue;
      }

      if (parsedRows.length >= MAX_IMPORT_ROWS) {
        throw new BusinessException({
          errorCode: 'EXCEL_ROW_LIMIT_EXCEEDED',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message: `จำนวนแถวข้อมูลเกินกำหนด (สูงสุด ${MAX_IMPORT_ROWS} รายการต่อไฟล์)`,
        });
      }

      const errors: string[] = [];
      if (!name) {
        errors.push('กรุณาระบุชื่อ-นามสกุล');
      }
      if (!email) {
        errors.push('กรุณาระบุ Email');
      } else if (!EMAIL_REGEX.test(email)) {
        errors.push('รูปแบบ Email ไม่ถูกต้อง');
      } else if (seenEmails.has(email)) {
        errors.push('Email ซ้ำกันภายในไฟล์');
      } else {
        seenEmails.add(email);
      }

      parsedRows.push({
        rowNumber: r,
        name,
        email,
        isValid: errors.length === 0,
        errors,
      });
    }

    if (parsedRows.length === 0) {
      throw new BusinessException({
        errorCode: 'EMPTY_EXCEL_FILE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ไม่พบแถวข้อมูลผู้ใช้งานในไฟล์ Excel',
      });
    }

    return parsedRows;
  }

  async generateTemplateBuffer(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Users');

    sheet.columns = [
      { header: 'ชื่อ-นามสกุล', key: 'name', width: 32 },
      { header: 'Email', key: 'email', width: 30 },
    ];

    sheet.getRow(1).font = { bold: true };

    const guide = workbook.addWorksheet('คำแนะนำ');
    guide.columns = [{ header: 'คำแนะนำการนำเข้าผู้ใช้งาน', width: 90 }];
    guide.getRow(1).font = { bold: true };
    [
      '1) กรอกข้อมูลในชีต "Users" โดยเริ่มแถวที่ 2 (ห้ามแก้หัวตาราง)',
      '2) คอลัมน์ที่ต้องมี: ชื่อ-นามสกุล, Email',
      '3) Email ต้องเป็นอีเมลบัญชี KKU ของผู้ใช้ (@kku.ac.th หรือ @kkumail.com) และไม่ซ้ำกับผู้ใช้ที่มีอยู่ในระบบ',
      '4) ผู้ใช้จะเข้าสู่ระบบผ่าน KKU Single Sign-On (ไม่มีการเก็บรหัสผ่านในระบบ)',
      '5) นำเข้าได้ครั้งละไม่เกิน 500 แถว และบัญชีที่นำเข้าจะเป็นบทบาท EVALUATOR เท่านั้น',
      '6) ผู้ดูแลระบบ (ADMIN) ต้องสร้างผ่านหน้าผู้ใช้งานในระบบเท่านั้น',
    ].forEach((line) => guide.addRow([line]));

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
