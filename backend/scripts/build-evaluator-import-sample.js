// สร้างไฟล์ตัวอย่างนำเข้าผู้ประเมิน docs/06-data/evaluators-import-sample.xlsx
// รันจาก root: npm run build:evaluator-sample
const path = require('path');
const ExcelJS = require('exceljs');

const OUTPUT_PATH = path.resolve(
  __dirname,
  '../../docs/06-data/evaluators-import-sample.xlsx',
);

// ข้อมูลตัวอย่าง 5 รายการ (ไม่เก็บรหัสผ่าน ผู้ประเมินเข้าสู่ระบบด้วย KKU SSO)
const EVALUATORS = [
  { name: 'ผศ.ดร. อนันต์ วงศ์สุวรรณ', email: 'anan.w@kku.ac.th' },
  { name: 'อ.ดร. กัญญา รัตนโชติ', email: 'kanya.r@kku.ac.th' },
  { name: 'รศ.ดร. ธนากร ศรีประเสริฐ', email: 'thanakorn.s@kku.ac.th' },
  { name: 'ผศ.ดร. ปิยะนุช จันทร์เพ็ญ', email: 'piyanuch.c@kku.ac.th' },
  { name: 'อ.ดร. ธีรพงษ์ มณีโชติ', email: 'theerapong.m@kku.ac.th' },
];

async function buildWorkbook() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Users');
  sheet.columns = [
    { header: 'ชื่อ-นามสกุล', key: 'name', width: 32 },
    { header: 'Email', key: 'email', width: 30 },
  ];
  sheet.getRow(1).font = { bold: true };
  EVALUATORS.forEach((row) => sheet.addRow(row));
  return workbook;
}

async function main() {
  const workbook = await buildWorkbook();
  await workbook.xlsx.writeFile(OUTPUT_PATH);
  console.log(`Wrote ${OUTPUT_PATH} (${EVALUATORS.length} rows)`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { EVALUATORS, OUTPUT_PATH, buildWorkbook };
