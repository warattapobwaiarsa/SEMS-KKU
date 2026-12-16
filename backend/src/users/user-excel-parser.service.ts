import { HttpStatus, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { BusinessException } from '../common/http-exception.filter';

export interface ParsedUserRow {
  rowNumber: number;
  name: string;
  email: string;
  password: string;
  isValid: boolean;
  errors: string[];
}

const MAX_IMPORT_ROWS = 500;
const MIN_PASSWORD_LENGTH = 8;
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
    passwordCol: number;
  } {
    let nameCol = -1;
    let emailCol = -1;
    let passwordCol = -1;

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
      } else if (
        passwordCol === -1 &&
        (normalized.includes('password') ||
          normalized.includes('รหัสผ่าน') ||
          normalized === 'pass')
      ) {
        passwordCol = colNumber;
      }
    });

    if (nameCol === -1 || emailCol === -1 || passwordCol === -1) {
      throw new BusinessException({
        errorCode: 'INVALID_EXCEL_HEADERS',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message:
          'หัวตารางไฟล์ Excel ต้องมีคอลัมน์ "ชื่อ-นามสกุล", "Email" และ "Password"',
      });
    }

    return { nameCol, emailCol, passwordCol };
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
    const { nameCol, emailCol, passwordCol } =
      this.findColumnIndexes(headerRow);

    const parsedRows: ParsedUserRow[] = [];
    const seenEmails = new Set<string>();

    for (let r = 2; r <= worksheet.rowCount; r++) {
      const row = worksheet.getRow(r);
      const name = this.extractCellText(row.getCell(nameCol).value);
      const rawEmail = this.extractCellText(row.getCell(emailCol).value);
      const email = rawEmail.toLowerCase();
      const password = this.extractCellText(row.getCell(passwordCol).value);

      if (!name && !email && !password) {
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

      if (!password) {
        errors.push('กรุณาระบุ Password');
      } else if (password.length < MIN_PASSWORD_LENGTH) {
        errors.push(`Password ต้องมีอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`);
      }

      parsedRows.push({
        rowNumber: r,
        name,
        email,
        password,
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
      { header: 'Password', key: 'password', width: 22 },
    ];

    sheet.getRow(1).font = { bold: true };

    // ไม่ใส่แถวตัวอย่างที่มีรหัสผ่านจริงในไฟล์ template (ป้องกันการนำเข้าบัญชีที่รหัสผ่านรู้กันทั่วไป)
    const guide = workbook.addWorksheet('คำแนะนำ');
    guide.columns = [{ header: 'คำแนะนำการนำเข้าผู้ใช้งาน', width: 90 }];
    guide.getRow(1).font = { bold: true };
    [
      '1) กรอกข้อมูลในชีต "Users" โดยเริ่มแถวที่ 2 (ห้ามแก้หัวตาราง)',
      '2) คอลัมน์ที่ต้องมี: ชื่อ-นามสกุล, Email, Password',
      '3) Password ต้องมีอย่างน้อย 8 ตัวอักษร และต้องตั้งใหม่ไม่ซ้ำกับตัวอย่างในเอกสาร',
      '4) อีเมลต้องไม่ซ้ำกับผู้ใช้ที่มีอยู่ในระบบ',
      '5) นำเข้าได้ครั้งละไม่เกิน 500 แถว และบัญชีที่นำเข้าจะเป็นบทบาท EVALUATOR เท่านั้น',
      '6) ผู้ดูแลระบบ (ADMIN) ต้องสร้างผ่านหน้าผู้ใช้งานในระบบเท่านั้น',
    ].forEach((line) => guide.addRow([line]));

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
