import * as ExcelJS from 'exceljs';
import { UserExcelParserService } from './user-excel-parser.service';

describe('UserExcelParserService (template & validation)', () => {
  const service = new UserExcelParserService();

  it('template มีเฉพาะหัวตารางและไม่มีรหัสผ่าน hardcode', async () => {
    const buffer = await service.generateTemplateBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

    const sheet = workbook.getWorksheet('Users');
    expect(sheet).toBeDefined();
    // มีแค่แถวหัวตาราง ไม่มีข้อมูลตัวอย่างที่นำไป import ได้ทันที
    expect(sheet?.rowCount).toBe(1);
    expect(sheet?.getCell('A1').value).toBe('ชื่อ-นามสกุล');
    expect(sheet?.getCell('B1').value).toBe('Email');
    expect(sheet?.getCell('C1').value).toBe('Password');

    // ต้องไม่มีค่า password ใด ๆ ถูกฝังในไฟล์
    const allText: string[] = [];
    workbook.eachSheet((worksheet) => {
      worksheet.eachRow((row) => {
        row.eachCell((cell) => {
          if (typeof cell.value === 'string') {
            allText.push(cell.value);
          }
        });
      });
    });
    expect(allText.join(' ')).not.toMatch(/Kku@|Sems@|password\s*[:=]/i);

    // มีชีตคำแนะนำแยก และไม่ถูกอ่านเป็นข้อมูลนำเข้า (parser ใช้ชีตแรกเท่านั้น)
    expect(workbook.getWorksheet('คำแนะนำ')).toBeDefined();
  });

  it('แถวที่ไม่มีรหัสผ่านต้องถูกทำเครื่องหมายว่าไม่ผ่าน validation', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Users');
    sheet.addRow(['ชื่อ-นามสกุล', 'Email', 'Password']);
    sheet.addRow(['ผู้ประเมิน ทดสอบ', 'evaluator.test@kku.ac.th', '']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const rows = await service.parseUsersExcel(buffer);

    expect(rows).toHaveLength(1);
    expect(rows[0].isValid).toBe(false);
    expect(rows[0].errors).toContain('กรุณาระบุ Password');
  });

  it('รหัสผ่านสั้นกว่า 8 ตัวอักษรต้องไม่ผ่าน validation', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Users');
    sheet.addRow(['ชื่อ-นามสกุล', 'Email', 'Password']);
    sheet.addRow(['ผู้ประเมิน ทดสอบ', 'evaluator.test@kku.ac.th', 'short']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const rows = await service.parseUsersExcel(buffer);

    expect(rows[0].isValid).toBe(false);
    expect(rows[0].errors.join(' ')).toContain('อย่างน้อย 8');
  });
});
