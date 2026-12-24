import { HttpStatus, Injectable } from '@nestjs/common';
import {
  AuditAction,
  EvaluationStatus,
  RoundStatus,
  SubCriteriaType,
} from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { AppException } from '../common/exceptions/app.exception';
import { BusinessException } from '../common/http-exception.filter';
import { PrismaService } from '../prisma/prisma.service';
import { ExportRawScoresQueryDto } from './dto/export-raw-scores-query.dto';
import { calculateFinalScore, FinalScore } from './final-score';
import { compareApplicantRanking } from './ranking';

interface SubCriteriaColumn {
  id: number;
  title: string;
  type: SubCriteriaType;
  maxScore: number | null;
  allowComment: boolean;
}

interface EvaluatorColumn {
  id: number;
  name: string;
  email: string;
}

interface ExportEvaluationItem {
  subCriteriaId: number;
  score: number | null;
  comment: string | null;
  textValue: string | null;
}

interface ExportEvaluationRecord {
  totalScore: number | null;
  submittedAt: Date | null;
  evaluator: EvaluatorColumn;
  items: ExportEvaluationItem[];
}

interface RankedApplicantRow {
  rank: number;
  studentCode: string;
  titlePrefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  faculty: string;
  major: string;
  studyYear: number;
  gpa: number;
  finalScore: FinalScore;
  evaluations: ExportEvaluationRecord[];
}

export interface ExportRawScoresResult {
  buffer: Buffer;
  filename: string;
}

interface ScoreStats {
  average: number;
  max: number;
  min: number;
}

interface BuildOverviewParams {
  roundName: string;
  academicYear: number;
  semester: number;
  targetScore: number;
  facultyFilter: string | null;
  exportedAt: Date;
  exportedBy: string | null;
  rows: RankedApplicantRow[];
  evaluators: EvaluatorColumn[];
}

const OVERVIEW_COLUMN_COUNT = 7;
const HEADER_ARGB = 'FFE5E7EB';
const HEADER_FONT_ARGB = 'FF000000';
const NO_SCORE = '-';

function summarizeScores(values: number[]): ScoreStats {
  if (values.length === 0) {
    return { average: 0, max: 0, min: 0 };
  }
  const sum = values.reduce((total, value) => total + value, 0);
  return {
    average: sum / values.length,
    max: values.reduce((acc, value) => Math.max(acc, value)),
    min: values.reduce((acc, value) => Math.min(acc, value)),
  };
}

function applyColumnWidths(sheet: ExcelJS.Worksheet, widths: number[]): void {
  widths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });
}

function applyAutoFilter(
  sheet: ExcelJS.Worksheet,
  headerRowNumber: number,
  columnCount: number,
): void {
  sheet.autoFilter = {
    from: { row: headerRowNumber, column: 1 },
    to: { row: headerRowNumber, column: columnCount },
  };
}

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * ป้องกัน Excel Formula Injection โดยเติม ' นำหน้าข้อความที่ขึ้นต้นด้วยอักขระสูตร
 */
export function sanitizeExcelCell(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const text = String(value);
  return FORMULA_PREFIX_REGEX.test(text) ? `'${text}` : text;
}

function formatDateTimeBangkok(date: Date | null): string {
  if (!date) return '';
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function applyHeaderCellStyle(cell: ExcelJS.Cell): void {
  cell.font = { bold: true, color: { argb: HEADER_FONT_ARGB } };
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: HEADER_ARGB },
  };
  cell.alignment = {
    vertical: 'middle',
    horizontal: 'center',
    wrapText: true,
  };
}

function styleHeaderRow(row: ExcelJS.Row, columnCount?: number): void {
  const count = columnCount ?? row.cellCount;
  for (let col = 1; col <= count; col++) {
    applyHeaderCellStyle(row.getCell(col));
  }
  row.height = 28;
}

@Injectable()
export class EvaluationExportService {
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * ส่งออกคะแนนดิบการประเมินของรอบทุนที่ปิดแล้วเป็นไฟล์ Excel (.xlsx)
   * - อนุญาตเฉพาะรอบที่มีสถานะ CLOSED เท่านั้น
   * - รวมเฉพาะผลประเมินที่มีสถานะ SUBMITTED [BR-SCR-01]
   * - ไม่รวมข้อมูลอ่อนไหวส่วนบุคคล (PDPA)
   */
  async exportRoundRawScores(
    roundId: number,
    query: ExportRawScoresQueryDto,
    actorId?: number,
  ): Promise<ExportRawScoresResult> {
    const round = await this.prismaService.scholarshipRound.findUnique({
      where: { id: roundId },
      select: {
        id: true,
        name: true,
        academicYear: true,
        semester: true,
        status: true,
        criteria: {
          select: {
            id: true,
            name: true,
            targetScore: true,
            subCriteria: {
              orderBy: { sortOrder: 'asc' },
              select: {
                id: true,
                title: true,
                type: true,
                maxScore: true,
                allowComment: true,
              },
            },
          },
        },
      },
    });

    if (!round) {
      throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    if (round.status !== RoundStatus.CLOSED) {
      throw new BusinessException({
        errorCode: 'ROUND_NOT_CLOSED',
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'สามารถส่งออกคะแนนดิบได้เฉพาะรอบทุนที่ปิดแล้วเท่านั้น',
      });
    }

    const facultyFilter =
      query.faculty && query.faculty.trim() !== ''
        ? query.faculty.trim()
        : undefined;

    const applicants = await this.prismaService.applicant.findMany({
      where: {
        roundId,
        ...(facultyFilter
          ? { faculty: { equals: facultyFilter, mode: 'insensitive' } }
          : {}),
      },
      select: {
        id: true,
        studentCode: true,
        titlePrefix: true,
        firstName: true,
        lastName: true,
        faculty: true,
        major: true,
        studyYear: true,
        gpa: true,
        evaluations: {
          where: { status: EvaluationStatus.SUBMITTED },
          orderBy: { evaluatorId: 'asc' },
          select: {
            totalScore: true,
            submittedAt: true,
            evaluator: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
            items: {
              select: {
                subCriteriaId: true,
                score: true,
                comment: true,
                textValue: true,
              },
            },
          },
        },
      },
    });

    const rankedRows = this.rankApplicants(applicants);
    const subCriteria = round.criteria?.subCriteria ?? [];
    const targetScore = round.criteria?.targetScore ?? 100;
    const evaluators = this.collectUniqueEvaluators(rankedRows);
    const exportedAt = new Date();
    const exportedBy = await this.findActorName(actorId);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SEMS-KKU';
    workbook.created = exportedAt;

    this.buildOverviewSheet(workbook, {
      roundName: round.name,
      academicYear: round.academicYear,
      semester: round.semester,
      targetScore,
      facultyFilter: facultyFilter ?? null,
      exportedAt,
      exportedBy,
      rows: rankedRows,
      evaluators,
    });
    this.buildRankingSheet(workbook, rankedRows);
    this.buildRawScoresSheet(workbook, rankedRows, subCriteria, targetScore);
    this.buildSummarySheet(workbook, rankedRows, evaluators, subCriteria);
    this.buildCommentsSheet(workbook, rankedRows, subCriteria);

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const totalEvaluations = rankedRows.reduce(
      (sum, row) => sum + row.evaluations.length,
      0,
    );

    await this.prismaService.auditLog.create({
      data: {
        actorId: actorId ?? null,
        action: AuditAction.EXPORT_EVALUATION_REPORT,
        entityType: 'ScholarshipRound',
        entityId: String(roundId),
        roundId,
        detail: {
          reportType: 'RAW_SCORES_EXCEL',
          faculty: facultyFilter ?? null,
          applicantCount: rankedRows.length,
          evaluationCount: totalEvaluations,
        },
      },
    });

    const dateTag = new Date().toISOString().slice(0, 10);
    return {
      buffer,
      filename: `raw-scores-round-${roundId}-${dateTag}.xlsx`,
    };
  }

  private async findActorName(actorId?: number): Promise<string | null> {
    if (!actorId) {
      return null;
    }
    const actor = await this.prismaService.user.findUnique({
      where: { id: actorId },
      select: { name: true },
    });
    return actor?.name ?? null;
  }

  private rankApplicants(
    applicants: Array<{
      studentCode: string;
      titlePrefix: string;
      firstName: string;
      lastName: string;
      faculty: string;
      major: string;
      studyYear: number;
      gpa: unknown;
      evaluations: ExportEvaluationRecord[];
    }>,
  ): RankedApplicantRow[] {
    const calculated = applicants.map((applicant) => {
      const finalScore = calculateFinalScore(
        applicant.evaluations.map((ev) => ({
          status: EvaluationStatus.SUBMITTED,
          totalScore: ev.totalScore,
        })),
      );
      return {
        studentCode: applicant.studentCode,
        titlePrefix: applicant.titlePrefix,
        firstName: applicant.firstName,
        lastName: applicant.lastName,
        fullName: `${applicant.titlePrefix}${applicant.firstName} ${applicant.lastName}`,
        faculty: applicant.faculty,
        major: applicant.major,
        studyYear: applicant.studyYear,
        gpa: Number(applicant.gpa),
        finalScore,
        evaluations: applicant.evaluations,
      };
    });

    calculated.sort((a, b) =>
      compareApplicantRanking(
        { studentCode: a.studentCode, average: a.finalScore.average },
        { studentCode: b.studentCode, average: b.finalScore.average },
      ),
    );

    return calculated.map((row, index) => ({
      ...row,
      rank: index + 1,
    }));
  }

  private collectUniqueEvaluators(
    rows: RankedApplicantRow[],
  ): EvaluatorColumn[] {
    const map = new Map<number, EvaluatorColumn>();
    for (const row of rows) {
      for (const ev of row.evaluations) {
        if (!map.has(ev.evaluator.id)) {
          map.set(ev.evaluator.id, ev.evaluator);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.id - b.id);
  }

  private addOverviewSectionTitle(
    sheet: ExcelJS.Worksheet,
    title: string,
  ): void {
    const row = sheet.addRow([title]);
    sheet.mergeCells(row.number, 1, row.number, OVERVIEW_COLUMN_COUNT);
    const cell = row.getCell(1);
    applyHeaderCellStyle(cell);
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    for (let col = 2; col <= OVERVIEW_COLUMN_COUNT; col++) {
      row.getCell(col).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: HEADER_ARGB },
      };
    }
    row.height = 22;
  }

  private buildOverviewSheet(
    workbook: ExcelJS.Workbook,
    params: BuildOverviewParams,
  ): void {
    const sheet = workbook.addWorksheet('Overview');
    applyColumnWidths(sheet, [28, 28, 20, 20, 16, 16, 22]);

    // 1) ส่วนหัวรายงาน
    const titleRow = sheet.addRow(['รายงานสรุปผลการประเมินรอบทุน']);
    sheet.mergeCells(1, 1, 1, OVERVIEW_COLUMN_COUNT);
    titleRow.getCell(1).font = { bold: true, size: 14 };
    titleRow.getCell(1).alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    titleRow.height = 26;
    sheet.addRow([]);

    this.addOverviewSectionTitle(sheet, 'ข้อมูลรอบทุน');
    const infoRows: Array<[string, string | number]> = [
      ['ชื่อรอบทุน', sanitizeExcelCell(params.roundName)],
      ['ปีการศึกษา / ภาคเรียน', `${params.academicYear} / ${params.semester}`],
      ['คะแนนเต็มของรอบ', params.targetScore],
      ['วันที่ส่งออก', formatDateTimeBangkok(params.exportedAt)],
      [
        'ตัวกรองคณะ',
        params.facultyFilter
          ? sanitizeExcelCell(params.facultyFilter)
          : 'ทั้งหมด',
      ],
      [
        'ผู้ส่งออก',
        params.exportedBy ? sanitizeExcelCell(params.exportedBy) : 'ไม่ระบุ',
      ],
    ];
    for (const [label, value] of infoRows) {
      const row = sheet.addRow([label, value]);
      row.getCell(1).font = { bold: true };
    }
    sheet.addRow([]);

    // 2) การ์ดสรุป (KPI)
    const evaluatedRows = params.rows.filter(
      (row) => row.evaluations.length > 0,
    );
    const totalEvaluations = params.rows.reduce(
      (sum, row) => sum + row.evaluations.length,
      0,
    );
    const roundStats = summarizeScores(
      evaluatedRows.map((row) => row.finalScore.average),
    );

    this.addOverviewSectionTitle(sheet, 'สรุปภาพรวม');
    styleHeaderRow(sheet.addRow(['รายการ', 'ค่า']));
    const kpiRows: Array<[string, number, string | null]> = [
      ['จำนวนผู้สมัครทั้งหมด', params.rows.length, null],
      ['จำนวนผู้สมัครที่มีผลประเมิน', evaluatedRows.length, null],
      ['จำนวนผู้ประเมินที่ส่งผลแล้ว', params.evaluators.length, null],
      ['จำนวนผลประเมินที่ Submitted', totalEvaluations, null],
      ['คะแนนเฉลี่ยของรอบ', roundStats.average, '0.00'],
      ['คะแนนสูงสุดของรอบ', roundStats.max, '0.00'],
      ['คะแนนต่ำสุดของรอบ', roundStats.min, '0.00'],
    ];
    for (const [label, value, numFmt] of kpiRows) {
      const row = sheet.addRow([label, value]);
      row.getCell(1).font = { bold: true };
      if (numFmt) {
        row.getCell(2).numFmt = numFmt;
      }
    }
    sheet.addRow([]);

    // 3) ตารางสรุปตามคณะ
    this.addOverviewSectionTitle(sheet, 'สรุปตามคณะ');
    styleHeaderRow(
      sheet.addRow([
        'คณะ',
        'จำนวนผู้สมัคร',
        'คะแนนเฉลี่ย',
        'คะแนนสูงสุด',
        'คะแนนต่ำสุด',
      ]),
    );
    const facultyMap = new Map<string, RankedApplicantRow[]>();
    for (const row of params.rows) {
      const list = facultyMap.get(row.faculty) ?? [];
      list.push(row);
      facultyMap.set(row.faculty, list);
    }
    const facultyNames = Array.from(facultyMap.keys()).sort((a, b) =>
      a.localeCompare(b, 'th'),
    );
    for (const faculty of facultyNames) {
      const list = facultyMap.get(faculty) ?? [];
      const stats = summarizeScores(
        list
          .filter((row) => row.evaluations.length > 0)
          .map((row) => row.finalScore.average),
      );
      const row = sheet.addRow([
        sanitizeExcelCell(faculty),
        list.length,
        stats.average,
        stats.max,
        stats.min,
      ]);
      row.getCell(3).numFmt = '0.00';
      row.getCell(4).numFmt = '0.00';
      row.getCell(5).numFmt = '0.00';
    }
    const facultyNote = sheet.addRow([
      'หมายเหตุ: คะแนนเฉลี่ย/สูงสุด/ต่ำสุด คำนวณจากผู้สมัครที่มีผลประเมิน Submitted เท่านั้น',
    ]);
    facultyNote.getCell(1).font = {
      italic: true,
      size: 10,
      color: { argb: 'FF6B7280' },
    };
    sheet.addRow([]);

    // 4) ตารางสรุปตามผู้ประเมิน
    this.addOverviewSectionTitle(sheet, 'สรุปตามผู้ประเมิน');
    styleHeaderRow(
      sheet.addRow([
        'ผู้ประเมิน',
        'อีเมล',
        'จำนวนที่ประเมิน',
        'คะแนนเฉลี่ยที่ให้',
        'คะแนนสูงสุด',
        'คะแนนต่ำสุด',
        'เวลาที่ส่งล่าสุด',
      ]),
    );
    for (const evaluator of params.evaluators) {
      const evaluations = params.rows.flatMap((row) =>
        row.evaluations.filter((ev) => ev.evaluator.id === evaluator.id),
      );
      const scores = evaluations
        .map((ev) => ev.totalScore)
        .filter((score): score is number => score !== null);
      const stats = summarizeScores(scores);
      const latestSubmittedAt = evaluations.reduce<Date | null>(
        (latest, ev) => {
          if (!ev.submittedAt) return latest;
          if (!latest || ev.submittedAt > latest) return ev.submittedAt;
          return latest;
        },
        null,
      );
      const row = sheet.addRow([
        sanitizeExcelCell(evaluator.name),
        sanitizeExcelCell(evaluator.email),
        evaluations.length,
        stats.average,
        stats.max,
        stats.min,
        formatDateTimeBangkok(latestSubmittedAt),
      ]);
      row.getCell(4).numFmt = '0.00';
      row.getCell(5).numFmt = '0.00';
      row.getCell(6).numFmt = '0.00';
    }
    sheet.addRow([]);

    // 5) ตาราง 10 อันดับแรก
    this.addOverviewSectionTitle(sheet, 'ผู้สมัคร 10 อันดับแรก');
    const topHeaderRow = sheet.addRow([
      'อันดับ',
      'รหัสนักศึกษา',
      'ชื่อ-สกุล',
      'คณะ',
      'จำนวนผู้ประเมิน',
      'คะแนนเฉลี่ย',
    ]);
    styleHeaderRow(topHeaderRow);
    for (const app of params.rows.slice(0, 10)) {
      const row = sheet.addRow([
        app.rank,
        sanitizeExcelCell(app.studentCode),
        sanitizeExcelCell(app.fullName),
        sanitizeExcelCell(app.faculty),
        app.finalScore.count,
        app.finalScore.average,
      ]);
      row.getCell(6).numFmt = '0.00';
    }
    // Excel เปิด AutoFilter ได้ 1 จุดต่อชีต จึงวางที่ตาราง 10 อันดับแรก
    applyAutoFilter(sheet, topHeaderRow.number, 6);
  }

  /**
   * ชีตรายชื่อผู้สมัครพร้อมคะแนน เรียงตามอันดับ (อันดับเดียวกับระบบ)
   */
  private buildRankingSheet(
    workbook: ExcelJS.Workbook,
    rows: RankedApplicantRow[],
  ): void {
    const sheet = workbook.addWorksheet('Ranking', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    const headers = [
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
    ];
    styleHeaderRow(sheet.addRow(headers), headers.length);

    for (const app of rows) {
      const row = sheet.addRow([
        app.rank,
        sanitizeExcelCell(app.studentCode),
        sanitizeExcelCell(app.titlePrefix),
        sanitizeExcelCell(app.firstName),
        sanitizeExcelCell(app.lastName),
        sanitizeExcelCell(app.faculty),
        sanitizeExcelCell(app.major),
        app.studyYear,
        app.gpa,
        app.finalScore.count,
        app.finalScore.average,
      ]);
      row.getCell(9).numFmt = '0.00';
      row.getCell(11).numFmt = '0.00';
    }

    applyColumnWidths(sheet, [8, 14, 10, 16, 16, 22, 22, 8, 8, 12, 14]);
    applyAutoFilter(sheet, 1, headers.length);
  }

  private buildRawScoresSheet(
    workbook: ExcelJS.Workbook,
    rows: RankedApplicantRow[],
    subCriteria: SubCriteriaColumn[],
    targetScore: number,
  ): void {
    const sheet = workbook.addWorksheet('Raw Scores', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    const headers: string[] = [
      'อันดับ',
      'รหัสนักศึกษา',
      'ชื่อ-สกุล',
      'คณะ',
      'สาขา',
      'ชั้นปี',
      'GPAX',
      'ผู้ประเมิน',
      'อีเมลผู้ประเมิน',
      'เวลาที่ส่งผล',
    ];

    for (const sc of subCriteria) {
      if (sc.type === SubCriteriaType.SCORED) {
        headers.push(`${sc.title} (เต็ม ${sc.maxScore ?? 0})`);
        if (sc.allowComment) {
          headers.push(`ความเห็น: ${sc.title}`);
        }
      } else {
        headers.push(`${sc.title} (ข้อความ)`);
      }
    }
    headers.push(`คะแนนรวม (เต็ม ${targetScore})`);

    styleHeaderRow(sheet.addRow(headers), headers.length);

    for (const app of rows) {
      for (const ev of app.evaluations) {
        const itemBySubId = new Map<number, ExportEvaluationItem>();
        for (const item of ev.items) {
          itemBySubId.set(item.subCriteriaId, item);
        }

        const rowValues: Array<string | number | null> = [
          app.rank,
          sanitizeExcelCell(app.studentCode),
          sanitizeExcelCell(app.fullName),
          sanitizeExcelCell(app.faculty),
          sanitizeExcelCell(app.major),
          app.studyYear,
          app.gpa,
          sanitizeExcelCell(ev.evaluator.name),
          sanitizeExcelCell(ev.evaluator.email),
          formatDateTimeBangkok(ev.submittedAt),
        ];

        for (const sc of subCriteria) {
          const item = itemBySubId.get(sc.id);
          if (sc.type === SubCriteriaType.SCORED) {
            rowValues.push(item?.score ?? null);
            if (sc.allowComment) {
              rowValues.push(sanitizeExcelCell(item?.comment));
            }
          } else {
            rowValues.push(sanitizeExcelCell(item?.textValue));
          }
        }
        rowValues.push(ev.totalScore ?? null);

        const addedRow = sheet.addRow(rowValues);
        addedRow.getCell(7).numFmt = '0.00';
      }
    }

    sheet.columns.forEach((col) => {
      col.width = 20;
    });
    sheet.getColumn(1).width = 10;
    sheet.getColumn(6).width = 10;
    sheet.getColumn(7).width = 10;
    applyAutoFilter(sheet, 1, headers.length);
  }

  /**
   * ชีตรวม Summary + Evaluator Scores:
   * หนึ่งแถวต่อผู้สมัคร แสดงคะแนนรวมและคะแนนรายเกณฑ์ย่อยของผู้ประเมินแต่ละคน
   * พร้อมคะแนนสูงสุด ต่ำสุด ส่วนต่าง และคะแนนเฉลี่ยรวม
   * หัวตาราง 2 แถว: แถวบนเป็นชื่อกลุ่มผู้ประเมิน แถวล่างเป็นชื่อคอลัมน์
   * (ความคิดเห็น/ข้อความอยู่ในชีต Comments)
   */
  private buildSummarySheet(
    workbook: ExcelJS.Workbook,
    rows: RankedApplicantRow[],
    evaluators: EvaluatorColumn[],
    subCriteria: SubCriteriaColumn[],
  ): void {
    const sheet = workbook.addWorksheet('Summary', {
      views: [{ state: 'frozen', ySplit: 2 }],
    });

    const scoredCriteria = subCriteria.filter(
      (sc) => sc.type === SubCriteriaType.SCORED,
    );
    const baseHeaders = [
      'อันดับ',
      'รหัสนักศึกษา',
      'ชื่อ-สกุล',
      'คณะ',
      'สาขา',
      'ชั้นปี',
      'GPAX',
      'จำนวนผู้ประเมิน',
    ];
    const summaryLabels = [
      'คะแนนสูงสุด',
      'คะแนนต่ำสุด',
      'ส่วนต่าง (สูงสุด-ต่ำสุด)',
      'คะแนนเฉลี่ยรวม',
    ];

    const groupCells: string[] = baseHeaders.map(() => '');
    const subCells: string[] = [...baseHeaders];
    const evaluatorBlocks: Array<{
      id: number;
      startCol: number;
      endCol: number;
    }> = [];

    for (const evaluator of evaluators) {
      const startCol = groupCells.length + 1;
      groupCells.push(`ผู้ประเมิน: ${sanitizeExcelCell(evaluator.name)}`);
      subCells.push('คะแนนรวม');
      for (const sc of scoredCriteria) {
        groupCells.push('');
        subCells.push(sanitizeExcelCell(sc.title));
      }
      evaluatorBlocks.push({
        id: evaluator.id,
        startCol,
        endCol: groupCells.length,
      });
    }

    const summaryStartCol = groupCells.length + 1;
    groupCells.push('สรุปคะแนน');
    for (let i = 1; i < summaryLabels.length; i++) {
      groupCells.push('');
    }
    subCells.push(...summaryLabels);

    const totalColumns = groupCells.length;
    const groupRow = sheet.addRow(groupCells);
    const subHeaderRow = sheet.addRow(subCells);

    for (const block of evaluatorBlocks) {
      sheet.mergeCells(
        groupRow.number,
        block.startCol,
        groupRow.number,
        block.endCol,
      );
    }
    sheet.mergeCells(
      groupRow.number,
      summaryStartCol,
      groupRow.number,
      totalColumns,
    );
    styleHeaderRow(groupRow, totalColumns);
    styleHeaderRow(subHeaderRow, totalColumns);

    const maxCol = summaryStartCol;
    const minCol = summaryStartCol + 1;
    const diffCol = summaryStartCol + 2;
    const averageCol = summaryStartCol + 3;

    for (const app of rows) {
      const evaluationByEvaluatorId = new Map<number, ExportEvaluationRecord>();
      for (const ev of app.evaluations) {
        evaluationByEvaluatorId.set(ev.evaluator.id, ev);
      }

      const rowValues: Array<string | number> = [
        app.rank,
        sanitizeExcelCell(app.studentCode),
        sanitizeExcelCell(app.fullName),
        sanitizeExcelCell(app.faculty),
        sanitizeExcelCell(app.major),
        app.studyYear,
        app.gpa,
        app.finalScore.count,
      ];

      for (const evaluator of evaluators) {
        const ev = evaluationByEvaluatorId.get(evaluator.id);
        rowValues.push(ev?.totalScore ?? NO_SCORE);
        for (const sc of scoredCriteria) {
          const item = ev?.items.find((it) => it.subCriteriaId === sc.id);
          rowValues.push(item?.score ?? NO_SCORE);
        }
      }

      const numericScores = app.evaluations
        .map((ev) => ev.totalScore)
        .filter((score): score is number => score !== null);
      const hasScores = numericScores.length > 0;
      const maxScore = hasScores ? Math.max(...numericScores) : null;
      const minScore = hasScores ? Math.min(...numericScores) : null;
      const diff =
        maxScore !== null && minScore !== null ? maxScore - minScore : null;

      rowValues.push(
        maxScore ?? NO_SCORE,
        minScore ?? NO_SCORE,
        diff ?? NO_SCORE,
        app.finalScore.average,
      );

      const addedRow = sheet.addRow(rowValues);
      addedRow.getCell(7).numFmt = '0.00';
      addedRow.getCell(averageCol).numFmt = '0.00';
      if (maxScore !== null) addedRow.getCell(maxCol).numFmt = '0.00';
      if (minScore !== null) addedRow.getCell(minCol).numFmt = '0.00';
      if (diff !== null) addedRow.getCell(diffCol).numFmt = '0.00';
      for (const block of evaluatorBlocks) {
        for (let col = block.startCol; col <= block.endCol; col++) {
          const cell = addedRow.getCell(col);
          if (typeof cell.value === 'number') {
            cell.numFmt = '0.00';
          }
        }
      }
    }

    const evaluatorBlockWidth = 1 + scoredCriteria.length;
    applyColumnWidths(sheet, [
      8,
      14,
      22,
      22,
      22,
      8,
      8,
      12,
      ...evaluators.flatMap(() => Array<number>(evaluatorBlockWidth).fill(10)),
      12,
      12,
      16,
      14,
    ]);
    applyAutoFilter(sheet, subHeaderRow.number, totalColumns);
  }

  /**
   * รวมความคิดเห็น/ข้อความแบบหนึ่งแถวต่อหนึ่งความเห็น เพื่อไม่ให้ชีตกว้าง
   */
  private buildCommentsSheet(
    workbook: ExcelJS.Workbook,
    rows: RankedApplicantRow[],
    subCriteria: SubCriteriaColumn[],
  ): void {
    const sheet = workbook.addWorksheet('Comments', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    const commentColumns = subCriteria.filter(
      (sc) =>
        sc.type === SubCriteriaType.TEXT ||
        (sc.type === SubCriteriaType.SCORED && sc.allowComment),
    );

    const headers = [
      'อันดับ',
      'รหัสนักศึกษา',
      'ชื่อ-สกุล',
      'เกณฑ์ย่อย',
      'ผู้ประเมิน',
      'ความคิดเห็น / ข้อความ',
    ];
    styleHeaderRow(sheet.addRow(headers), headers.length);

    for (const app of rows) {
      for (const sc of commentColumns) {
        const criteriaLabel =
          sc.type === SubCriteriaType.SCORED
            ? sc.title
            : `${sc.title} (ข้อความ)`;
        for (const ev of app.evaluations) {
          const item = ev.items.find((it) => it.subCriteriaId === sc.id);
          const value =
            sc.type === SubCriteriaType.SCORED
              ? item?.comment
              : item?.textValue;
          if (!value || value.trim() === '') {
            continue;
          }
          const row = sheet.addRow([
            app.rank,
            sanitizeExcelCell(app.studentCode),
            sanitizeExcelCell(app.fullName),
            sanitizeExcelCell(criteriaLabel),
            sanitizeExcelCell(ev.evaluator.name),
            sanitizeExcelCell(value),
          ]);
          const commentCell = row.getCell(6);
          commentCell.alignment = { wrapText: true, vertical: 'top' };
        }
      }
    }

    applyColumnWidths(sheet, [8, 14, 22, 20, 18, 60]);
    applyAutoFilter(sheet, 1, headers.length);
  }
}
