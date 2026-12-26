import { RoundStatus, SubCriteriaType } from '../generated/prisma/client';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service';
import { EvaluationExportService } from './evaluation-export.service';

const roundFixture = {
  id: 1,
  name: 'ทุนการศึกษาประจำปี 2569',
  academicYear: 2569,
  semester: 1,
  status: RoundStatus.CLOSED,
  criteria: {
    id: 10,
    name: 'เกณฑ์ประเมิน',
    targetScore: 100,
    subCriteria: [
      {
        id: 101,
        title: 'ความรู้',
        type: SubCriteriaType.SCORED,
        maxScore: 50,
        allowComment: true,
      },
      {
        id: 102,
        title: 'การนำเสนอ',
        type: SubCriteriaType.SCORED,
        maxScore: 50,
        allowComment: false,
      },
    ],
  },
};

function makeApplicant(
  studentCode: string,
  faculty: string,
  evaluations: Array<{
    evaluator: { id: number; name: string; email: string };
    totalScore: number | null;
    submittedAt: Date | null;
    items?: Array<{
      subCriteriaId: number;
      score: number | null;
      comment: string | null;
      textValue: string | null;
    }>;
  }>,
) {
  return {
    id: studentCode.length,
    studentCode,
    titlePrefix: 'นาย',
    firstName: 'ทดสอบ',
    lastName: studentCode,
    faculty,
    major: 'สาขาทดสอบ',
    studyYear: 3,
    gpa: 3.5,
    evaluations: evaluations.map((ev) => ({
      totalScore: ev.totalScore,
      submittedAt: ev.submittedAt,
      evaluator: ev.evaluator,
      items: ev.items ?? [],
    })),
  };
}

const evaluator1 = { id: 1, name: 'อ.สมชาย', email: 'somchai@kku.ac.th' };
const evaluator2 = { id: 2, name: 'อ.สมหญิง', email: 'somying@kku.ac.th' };

const applicantsFixture = [
  makeApplicant('A001', 'คณะวิทยาศาสตร์', [
    {
      evaluator: evaluator1,
      totalScore: 80,
      submittedAt: new Date('2026-12-01T03:00:00Z'),
      items: [
        {
          subCriteriaId: 101,
          score: 40,
          comment: 'ดีมาก',
          textValue: null,
        },
      ],
    },
    {
      evaluator: evaluator2,
      totalScore: 90,
      submittedAt: new Date('2026-12-02T03:00:00Z'),
    },
  ]),
  makeApplicant('A002', 'คณะวิทยาศาสตร์', [
    {
      evaluator: evaluator1,
      totalScore: 70,
      submittedAt: new Date('2026-12-01T04:00:00Z'),
      items: [
        {
          subCriteriaId: 101,
          score: 30,
          comment: 'ควรปรับปรุง',
          textValue: null,
        },
      ],
    },
  ]),
  makeApplicant('A003', 'คณะวิศวกรรมศาสตร์', []),
  makeApplicant('A004', 'คณะวิศวกรรมศาสตร์', [
    {
      evaluator: evaluator2,
      totalScore: 100,
      submittedAt: new Date('2026-12-02T05:00:00Z'),
    },
  ]),
];

function createPrismaMock() {
  return {
    scholarshipRound: { findUnique: jest.fn().mockResolvedValue(roundFixture) },
    applicant: { findMany: jest.fn().mockResolvedValue(applicantsFixture) },
    user: {
      findUnique: jest.fn().mockResolvedValue({ name: 'ผู้ดูแลระบบ' }),
    },
    auditLog: {
      create: jest.fn((data: unknown): Promise<unknown> => {
        void data;
        return Promise.resolve({});
      }),
    },
  };
}

function cellText(sheet: ExcelJS.Worksheet, row: number, col: number): string {
  const value = sheet.getCell(row, col).value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value === 'object' && 'result' in value) {
    const result = (value as { result?: unknown }).result;
    if (typeof result === 'string' || typeof result === 'number') {
      return String(result);
    }
  }
  return '';
}

function findRowByFirstCell(
  sheet: ExcelJS.Worksheet,
  text: string,
  fromRow = 1,
): number {
  for (let row = fromRow; row <= sheet.rowCount; row++) {
    if (cellText(sheet, row, 1) === text) {
      return row;
    }
  }
  throw new Error(`row not found: ${text}`);
}

async function exportWorkbook() {
  const prisma = createPrismaMock();
  const service = new EvaluationExportService(
    prisma as unknown as PrismaService,
  );
  const result = await service.exportRoundRawScores(1, {}, 99);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(result.buffer as unknown as ExcelJS.Buffer);
  return { workbook, prisma, result };
}

describe('EvaluationExportService.exportRoundRawScores', () => {
  it('places the Overview sheet first, before Raw Scores and Summary', async () => {
    const { workbook } = await exportWorkbook();

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      'Overview',
      'Ranking',
      'Raw Scores',
      'Summary',
      'Comments',
    ]);
  });

  it('fills the report header and round information', async () => {
    const { workbook } = await exportWorkbook();
    const sheet = workbook.getWorksheet('Overview')!;

    expect(cellText(sheet, 1, 1)).toBe('รายงานสรุปผลการประเมินรอบทุน');

    const nameRow = findRowByFirstCell(sheet, 'ชื่อรอบทุน');
    expect(cellText(sheet, nameRow, 2)).toBe('ทุนการศึกษาประจำปี 2569');

    const yearRow = findRowByFirstCell(sheet, 'ปีการศึกษา / ภาคเรียน');
    expect(cellText(sheet, yearRow, 2)).toBe('2569 / 1');

    const targetRow = findRowByFirstCell(sheet, 'คะแนนเต็มของรอบ');
    expect(cellText(sheet, targetRow, 2)).toBe('100');

    const dateRow = findRowByFirstCell(sheet, 'วันที่ส่งออก');
    expect(cellText(sheet, dateRow, 2)).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/,
    );

    const facultyRow = findRowByFirstCell(sheet, 'ตัวกรองคณะ');
    expect(cellText(sheet, facultyRow, 2)).toBe('ทั้งหมด');

    const userRow = findRowByFirstCell(sheet, 'ผู้ส่งออก');
    expect(cellText(sheet, userRow, 2)).toBe('ผู้ดูแลระบบ');
  });

  it('computes round KPI values without any pass-target metric', async () => {
    const { workbook } = await exportWorkbook();
    const sheet = workbook.getWorksheet('Overview')!;

    const kpiHeaderRow = findRowByFirstCell(sheet, 'รายการ');
    expect(cellText(sheet, kpiHeaderRow, 2)).toBe('ค่า');

    const totalRow = findRowByFirstCell(sheet, 'จำนวนผู้สมัครทั้งหมด');
    expect(cellText(sheet, totalRow, 2)).toBe('4');

    const evaluatedRow = findRowByFirstCell(
      sheet,
      'จำนวนผู้สมัครที่มีผลประเมิน',
    );
    expect(cellText(sheet, evaluatedRow, 2)).toBe('3');

    const evaluatorCountRow = findRowByFirstCell(
      sheet,
      'จำนวนผู้ประเมินที่ส่งผลแล้ว',
    );
    expect(cellText(sheet, evaluatorCountRow, 2)).toBe('2');

    const evaluationCountRow = findRowByFirstCell(
      sheet,
      'จำนวนผลประเมินที่ Submitted',
    );
    expect(cellText(sheet, evaluationCountRow, 2)).toBe('4');

    // ผู้มีผลประเมิน: 100, 85, 70 -> เฉลี่ย 85
    const avgRow = findRowByFirstCell(sheet, 'คะแนนเฉลี่ยของรอบ');
    expect(Number(cellText(sheet, avgRow, 2))).toBeCloseTo(85, 5);

    const maxRow = findRowByFirstCell(sheet, 'คะแนนสูงสุดของรอบ');
    expect(Number(cellText(sheet, maxRow, 2))).toBe(100);

    const minRow = findRowByFirstCell(sheet, 'คะแนนต่ำสุดของรอบ');
    expect(Number(cellText(sheet, minRow, 2))).toBe(70);

    // ต้องไม่มีข้อมูล "ผ่านเป้า" ในชีต Overview
    const allText: string[] = [];
    for (let row = 1; row <= sheet.rowCount; row++) {
      for (let col = 1; col <= 7; col++) {
        allText.push(cellText(sheet, row, col));
      }
    }
    expect(allText.some((text) => text.includes('ผ่านเป้า'))).toBe(false);
  });

  it('groups scores by faculty with count, average, max and min', async () => {
    const { workbook } = await exportWorkbook();
    const sheet = workbook.getWorksheet('Overview')!;

    const headerRow = findRowByFirstCell(sheet, 'คณะ');
    expect(cellText(sheet, headerRow, 2)).toBe('จำนวนผู้สมัคร');
    expect(cellText(sheet, headerRow, 3)).toBe('คะแนนเฉลี่ย');
    expect(cellText(sheet, headerRow, 4)).toBe('คะแนนสูงสุด');
    expect(cellText(sheet, headerRow, 5)).toBe('คะแนนต่ำสุด');

    const faculties = new Map<string, string[]>();
    let row = headerRow + 1;
    while (cellText(sheet, row, 1) !== '' && cellText(sheet, row, 2) !== '') {
      faculties.set(cellText(sheet, row, 1), [
        cellText(sheet, row, 2),
        cellText(sheet, row, 3),
        cellText(sheet, row, 4),
        cellText(sheet, row, 5),
      ]);
      row++;
    }

    expect(faculties.size).toBe(2);

    const science = faculties.get('คณะวิทยาศาสตร์');
    expect(science).toBeDefined();
    expect(science![0]).toBe('2');
    expect(Number(science![1])).toBeCloseTo(77.5, 5);
    expect(Number(science![2])).toBe(85);
    expect(Number(science![3])).toBe(70);

    const engineering = faculties.get('คณะวิศวกรรมศาสตร์');
    expect(engineering).toBeDefined();
    expect(engineering![0]).toBe('2');
    expect(Number(engineering![1])).toBe(100);
    expect(Number(engineering![2])).toBe(100);
    expect(Number(engineering![3])).toBe(100);
  });

  it('groups scores by evaluator with count, average, max, min and latest time', async () => {
    const { workbook } = await exportWorkbook();
    const sheet = workbook.getWorksheet('Overview')!;

    const headerRow = findRowByFirstCell(sheet, 'ผู้ประเมิน');
    expect(cellText(sheet, headerRow, 2)).toBe('อีเมล');
    expect(cellText(sheet, headerRow, 3)).toBe('จำนวนที่ประเมิน');
    expect(cellText(sheet, headerRow, 4)).toBe('คะแนนเฉลี่ยที่ให้');
    expect(cellText(sheet, headerRow, 5)).toBe('คะแนนสูงสุด');
    expect(cellText(sheet, headerRow, 6)).toBe('คะแนนต่ำสุด');
    expect(cellText(sheet, headerRow, 7)).toBe('เวลาที่ส่งล่าสุด');

    const evaluators = new Map<string, string[]>();
    let row = headerRow + 1;
    while (cellText(sheet, row, 1) !== '') {
      evaluators.set(cellText(sheet, row, 1), [
        cellText(sheet, row, 2),
        cellText(sheet, row, 3),
        cellText(sheet, row, 4),
        cellText(sheet, row, 5),
        cellText(sheet, row, 6),
        cellText(sheet, row, 7),
      ]);
      row++;
    }

    expect(evaluators.size).toBe(2);

    const first = evaluators.get('อ.สมชาย');
    expect(first).toBeDefined();
    expect(first![0]).toBe('somchai@kku.ac.th');
    expect(first![1]).toBe('2');
    expect(Number(first![2])).toBeCloseTo(75, 5);
    expect(Number(first![3])).toBe(80);
    expect(Number(first![4])).toBe(70);
    expect(first![5]).toBe('2026-12-01 11:00');

    const second = evaluators.get('อ.สมหญิง');
    expect(second).toBeDefined();
    expect(second![1]).toBe('2');
    expect(Number(second![2])).toBeCloseTo(95, 5);
    expect(Number(second![3])).toBe(100);
    expect(Number(second![4])).toBe(90);
    expect(second![5]).toBe('2026-12-02 12:00');
  });

  it('lists the top 10 applicants in rank order', async () => {
    const { workbook } = await exportWorkbook();
    const sheet = workbook.getWorksheet('Overview')!;

    const headerRow = findRowByFirstCell(sheet, 'อันดับ');
    expect(cellText(sheet, headerRow, 2)).toBe('รหัสนักศึกษา');
    expect(cellText(sheet, headerRow, 3)).toBe('ชื่อ-สกุล');
    expect(cellText(sheet, headerRow, 4)).toBe('คณะ');
    expect(cellText(sheet, headerRow, 5)).toBe('จำนวนผู้ประเมิน');
    expect(cellText(sheet, headerRow, 6)).toBe('คะแนนเฉลี่ย');

    // A004 (100) -> A001 (85) -> A002 (70) -> A003 (0)
    expect(cellText(sheet, headerRow + 1, 1)).toBe('1');
    expect(cellText(sheet, headerRow + 1, 2)).toBe('A004');
    expect(Number(cellText(sheet, headerRow + 1, 6))).toBe(100);

    expect(cellText(sheet, headerRow + 2, 1)).toBe('2');
    expect(cellText(sheet, headerRow + 2, 2)).toBe('A001');
    expect(Number(cellText(sheet, headerRow + 2, 6))).toBeCloseTo(85, 5);

    expect(cellText(sheet, headerRow + 3, 1)).toBe('3');
    expect(cellText(sheet, headerRow + 3, 2)).toBe('A002');

    expect(cellText(sheet, headerRow + 4, 1)).toBe('4');
    expect(cellText(sheet, headerRow + 4, 2)).toBe('A003');
    expect(cellText(sheet, headerRow + 4, 5)).toBe('0');
  });

  it('lists applicants with score and info in rank order in Ranking', async () => {
    const { workbook } = await exportWorkbook();
    const sheet = workbook.getWorksheet('Ranking')!;

    const headers: string[] = [];
    for (let col = 1; col <= 11; col++) {
      headers.push(cellText(sheet, 1, col));
    }
    expect(headers).toEqual([
      'อันดับ',
      'รหัสนักศึกษา',
      'คำนำหน้า',
      'ชื่อ',
      'นามสกุล',
      'คณะ',
      'สาขา',
      'ชั้นปี',
      'GPAX',
      'จำนวนผู้ประเมิน',
      'คะแนนเฉลี่ย',
    ]);

    // A004 (100) -> A001 (85) -> A002 (70) -> A003 (0)
    expect(cellText(sheet, 2, 1)).toBe('1');
    expect(cellText(sheet, 2, 2)).toBe('A004');
    expect(cellText(sheet, 2, 3)).toBe('นาย');
    expect(cellText(sheet, 2, 4)).toBe('ทดสอบ');
    expect(cellText(sheet, 2, 5)).toBe('A004');
    expect(cellText(sheet, 2, 6)).toBe('คณะวิศวกรรมศาสตร์');
    expect(cellText(sheet, 2, 7)).toBe('สาขาทดสอบ');
    expect(cellText(sheet, 2, 8)).toBe('3');
    expect(cellText(sheet, 2, 9)).toBe('3.5');
    expect(cellText(sheet, 2, 10)).toBe('1');
    expect(Number(cellText(sheet, 2, 11))).toBe(100);

    expect(cellText(sheet, 3, 1)).toBe('2');
    expect(cellText(sheet, 3, 2)).toBe('A001');
    expect(Number(cellText(sheet, 3, 11))).toBeCloseTo(85, 5);

    expect(cellText(sheet, 4, 2)).toBe('A002');
    expect(cellText(sheet, 5, 2)).toBe('A003');
    expect(cellText(sheet, 5, 10)).toBe('0');

    expect(sheet.getColumn(1).width).toBe(8);
    expect(sheet.getColumn(2).width).toBe(14);
    expect(sheet.getColumn(6).width).toBe(22);
  });

  it('merges evaluator scores and sub-criteria scores into Summary', async () => {
    const { workbook, result } = await exportWorkbook();
    const rawScores = workbook.getWorksheet('Raw Scores')!;
    const summary = workbook.getWorksheet('Summary')!;

    expect(cellText(rawScores, 1, 1)).toBe('อันดับ');
    expect(cellText(rawScores, 1, 2)).toBe('รหัสนักศึกษา');

    // หัวตาราง 2 แถว: แถวบนเป็นชื่อกลุ่ม แถวล่างเป็นชื่อคอลัมน์
    const groupHeaders: string[] = [];
    const columnHeaders: string[] = [];
    for (let col = 1; col <= 18; col++) {
      groupHeaders.push(cellText(summary, 1, col));
      columnHeaders.push(cellText(summary, 2, col));
    }
    // ช่องที่ merge จะอ่านค่าเดียวกับช่องหัวกลุ่ม
    expect(groupHeaders).toEqual([
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'ผู้ประเมิน: อ.สมชาย',
      'ผู้ประเมิน: อ.สมชาย',
      'ผู้ประเมิน: อ.สมชาย',
      'ผู้ประเมิน: อ.สมหญิง',
      'ผู้ประเมิน: อ.สมหญิง',
      'ผู้ประเมิน: อ.สมหญิง',
      'สรุปคะแนน',
      'สรุปคะแนน',
      'สรุปคะแนน',
      'สรุปคะแนน',
    ]);
    expect(columnHeaders).toEqual([
      'อันดับ',
      'รหัสนักศึกษา',
      'ชื่อ-สกุล',
      'คณะ',
      'สาขา',
      'ชั้นปี',
      'GPAX',
      'จำนวนผู้ประเมิน',
      'คะแนนรวม',
      'ความรู้',
      'การนำเสนอ',
      'คะแนนรวม',
      'ความรู้',
      'การนำเสนอ',
      'คะแนนสูงสุด',
      'คะแนนต่ำสุด',
      'ส่วนต่าง (สูงสุด-ต่ำสุด)',
      'คะแนนเฉลี่ยรวม',
    ]);
    expect(columnHeaders.some((text) => text.includes('ผ่านเป้า'))).toBe(false);
    expect(
      columnHeaders.some(
        (text) => text.startsWith('ความเห็น') || text.endsWith('(ข้อความ)'),
      ),
    ).toBe(false);

    // แถวข้อมูลเริ่มที่แถว 3: A004 -> A001 -> A002 -> A003
    // A004: มีแค่ผู้ประเมิน 2 และไม่มีคะแนนรายข้อ
    expect(cellText(summary, 3, 1)).toBe('1');
    expect(cellText(summary, 3, 2)).toBe('A004');
    expect(cellText(summary, 3, 8)).toBe('1');
    expect(cellText(summary, 3, 9)).toBe('-');
    expect(cellText(summary, 3, 10)).toBe('-');
    expect(cellText(summary, 3, 11)).toBe('-');
    expect(cellText(summary, 3, 12)).toBe('100');
    expect(cellText(summary, 3, 13)).toBe('-');
    expect(cellText(summary, 3, 14)).toBe('-');
    expect(cellText(summary, 3, 15)).toBe('100');
    expect(cellText(summary, 3, 16)).toBe('100');
    expect(cellText(summary, 3, 17)).toBe('0');
    expect(cellText(summary, 3, 18)).toBe('100');

    // A001: ผู้ประเมิน 1 = 80 (ความรู้ 40), ผู้ประเมิน 2 = 90 -> ส่วนต่าง 10
    expect(cellText(summary, 4, 2)).toBe('A001');
    expect(cellText(summary, 4, 9)).toBe('80');
    expect(cellText(summary, 4, 10)).toBe('40');
    expect(cellText(summary, 4, 11)).toBe('-');
    expect(cellText(summary, 4, 12)).toBe('90');
    expect(cellText(summary, 4, 15)).toBe('90');
    expect(cellText(summary, 4, 16)).toBe('80');
    expect(cellText(summary, 4, 17)).toBe('10');
    expect(Number(cellText(summary, 4, 18))).toBeCloseTo(85, 5);

    // A002: ผู้ประเมิน 1 = 70 (ความรู้ 30) เท่านั้น
    expect(cellText(summary, 5, 2)).toBe('A002');
    expect(cellText(summary, 5, 9)).toBe('70');
    expect(cellText(summary, 5, 10)).toBe('30');
    expect(cellText(summary, 5, 12)).toBe('-');
    expect(cellText(summary, 5, 15)).toBe('70');
    expect(cellText(summary, 5, 17)).toBe('0');

    // A003: ไม่มีผลประเมิน -> ทุกช่องคะแนนเป็น '-'
    expect(cellText(summary, 6, 2)).toBe('A003');
    expect(cellText(summary, 6, 8)).toBe('0');
    for (let col = 9; col <= 17; col++) {
      expect(cellText(summary, 6, col)).toBe('-');
    }
    expect(cellText(summary, 6, 18)).toBe('0');

    // ความกว้างคอลัมน์แคบตามที่กำหนด
    expect(summary.getColumn(1).width).toBe(8);
    expect(summary.getColumn(2).width).toBe(14);
    expect(summary.getColumn(3).width).toBe(22);
    expect(summary.getColumn(9).width).toBe(12);
    expect(summary.getColumn(10).width).toBe(14);
    expect(summary.getColumn(12).width).toBe(12);
    expect(summary.getColumn(15).width).toBe(12);
    expect(summary.getColumn(16).width).toBe(12);
    expect(summary.getColumn(17).width).toBe(18);
    expect(summary.getColumn(18).width).toBe(14);

    expect(result.filename).toMatch(
      /^raw-scores-round-1-\d{4}-\d{2}-\d{2}\.xlsx$/,
    );
  });

  it('expands Summary header row height for long criteria titles', async () => {
    const prisma = createPrismaMock();
    const longTitle = 'คุณภาพและความเหมาะสมของโครงงานวิจัยเชิงประยุกต์';
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      ...roundFixture,
      criteria: {
        ...roundFixture.criteria,
        subCriteria: [
          { ...roundFixture.criteria.subCriteria[0], title: longTitle },
          roundFixture.criteria.subCriteria[1],
        ],
      },
    });
    const service = new EvaluationExportService(
      prisma as unknown as PrismaService,
    );
    const result = await service.exportRoundRawScores(1, {}, 99);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(result.buffer as unknown as ExcelJS.Buffer);
    const summary = workbook.getWorksheet('Summary')!;

    expect(summary.getRow(2).height).toBeGreaterThan(28);
    expect(cellText(summary, 2, 10)).toBe(longTitle);
    // หัวข้อสั้นยังเห็นครบและไม่ถูกตัด
    expect(cellText(summary, 2, 15)).toBe('คะแนนสูงสุด');
  });

  it('uses a neutral header style without blue colors in every sheet', async () => {
    const { workbook } = await exportWorkbook();

    for (const sheet of workbook.worksheets) {
      for (let row = 1; row <= sheet.rowCount; row++) {
        for (let col = 1; col <= 20; col++) {
          const fill = sheet.getCell(row, col).fill;
          if (fill && fill.type === 'pattern' && fill.fgColor) {
            expect(fill.fgColor.argb).not.toBe('FF1E40AF');
            expect(fill.fgColor.argb).not.toBe('FF047857');
          }
        }
      }
    }

    const ranking = workbook.getWorksheet('Ranking')!;
    expect(ranking.getCell(1, 1).fill).toMatchObject({
      pattern: 'solid',
      fgColor: { argb: 'FFE5E7EB' },
    });
    expect(ranking.getCell(1, 1).font).toMatchObject({
      bold: true,
      color: { argb: 'FF000000' },
    });

    const overview = workbook.getWorksheet('Overview')!;
    const sectionRow = findRowByFirstCell(overview, 'ข้อมูลรอบทุน');
    expect(overview.getCell(sectionRow, 1).fill).toMatchObject({
      pattern: 'solid',
      fgColor: { argb: 'FFE5E7EB' },
    });
  });

  it('lists comments in a separate Comments sheet, skipping empty text', async () => {
    const { workbook } = await exportWorkbook();
    const sheet = workbook.getWorksheet('Comments')!;

    const headers: string[] = [];
    for (let col = 1; col <= 6; col++) {
      headers.push(cellText(sheet, 1, col));
    }
    expect(headers).toEqual([
      'อันดับ',
      'รหัสนักศึกษา',
      'ชื่อ-สกุล',
      'เกณฑ์ย่อย',
      'ผู้ประเมิน',
      'ความคิดเห็น / ข้อความ',
    ]);

    // เฉพาะ 2 ความเห็นที่มีข้อความ: A001 (อันดับ 2) และ A002 (อันดับ 3)
    expect(sheet.rowCount).toBe(3);

    expect(cellText(sheet, 2, 1)).toBe('2');
    expect(cellText(sheet, 2, 2)).toBe('A001');
    expect(cellText(sheet, 2, 4)).toBe('ความรู้');
    expect(cellText(sheet, 2, 5)).toBe('อ.สมชาย');
    expect(cellText(sheet, 2, 6)).toBe('ดีมาก');

    expect(cellText(sheet, 3, 1)).toBe('3');
    expect(cellText(sheet, 3, 2)).toBe('A002');
    expect(cellText(sheet, 3, 6)).toBe('ควรปรับปรุง');

    expect(sheet.getColumn(6).width).toBe(60);
  });

  it('records an audit log after export', async () => {
    const { prisma } = await exportWorkbook();

    expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
    const payload = prisma.auditLog.create.mock.calls[0]?.[0] as {
      data: {
        actorId: number;
        roundId: number;
        detail: {
          reportType: string;
          applicantCount: number;
          evaluationCount: number;
        };
      };
    };
    expect(payload.data.actorId).toBe(99);
    expect(payload.data.roundId).toBe(1);
    expect(payload.data.detail.reportType).toBe('RAW_SCORES_EXCEL');
    expect(payload.data.detail.applicantCount).toBe(4);
    expect(payload.data.detail.evaluationCount).toBe(4);
  });
});
