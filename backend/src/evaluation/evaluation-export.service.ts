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

function styleHeaderRow(row: ExcelJS.Row, bgArgb: string): void {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: bgArgb },
  };
  row.alignment = {
    vertical: 'middle',
    horizontal: 'center',
    wrapText: true,
  };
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

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SEMS-KKU';
    workbook.created = new Date();

    this.buildRawScoresSheet(workbook, rankedRows, subCriteria, targetScore);
    this.buildSummarySheet(workbook, rankedRows, evaluators, subCriteria);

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

    styleHeaderRow(sheet.addRow(headers), 'FF1E40AF');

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
  }

  private buildSummarySheet(
    workbook: ExcelJS.Workbook,
    rows: RankedApplicantRow[],
    evaluators: EvaluatorColumn[],
    subCriteria: SubCriteriaColumn[],
  ): void {
    const sheet = workbook.addWorksheet('Summary', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    // คอลัมน์ข้อความ/ความคิดเห็น: เฉพาะข้อที่เปิดให้กรอกความเห็น (SCORED + allowComment)
    // และข้อแบบ TEXT เพื่อแสดงข้อความที่ผู้ประเมินพิมพ์ไว้ในชีทสรุป
    const textColumns = subCriteria.filter(
      (sc) =>
        sc.type === SubCriteriaType.TEXT ||
        (sc.type === SubCriteriaType.SCORED && sc.allowComment),
    );

    const headers: string[] = [
      'อันดับ',
      'รหัสนักศึกษา',
      'ชื่อ-สกุล',
      'คณะ',
      'สาขา',
      'ชั้นปี',
      'GPAX',
      'จำนวนผู้ประเมิน',
      ...evaluators.map((e) => `คะแนน: ${e.name}`),
      ...textColumns.map((sc) =>
        sc.type === SubCriteriaType.SCORED
          ? `ความเห็น: ${sc.title}`
          : `${sc.title} (ข้อความ)`,
      ),
      'คะแนนเฉลี่ยรวม',
    ];

    styleHeaderRow(sheet.addRow(headers), 'FF047857');

    for (const app of rows) {
      const scoreByEvaluatorId = new Map<number, number | null>();
      for (const ev of app.evaluations) {
        scoreByEvaluatorId.set(ev.evaluator.id, ev.totalScore);
      }

      const evaluatorScores = evaluators.map(
        (e) => scoreByEvaluatorId.get(e.id) ?? null,
      );

      const textCells = textColumns.map((sc) => {
        const entries: string[] = [];
        for (const ev of app.evaluations) {
          const item = ev.items.find((it) => it.subCriteriaId === sc.id);
          const value =
            sc.type === SubCriteriaType.SCORED
              ? item?.comment
              : item?.textValue;
          if (value && value.trim() !== '') {
            entries.push(`${ev.evaluator.name}: ${sanitizeExcelCell(value)}`);
          }
        }
        return entries.join('\n');
      });

      const addedRow = sheet.addRow([
        app.rank,
        sanitizeExcelCell(app.studentCode),
        sanitizeExcelCell(app.fullName),
        sanitizeExcelCell(app.faculty),
        sanitizeExcelCell(app.major),
        app.studyYear,
        app.gpa,
        app.finalScore.count,
        ...evaluatorScores,
        ...textCells,
        app.finalScore.average,
      ]);

      addedRow.getCell(7).numFmt = '0.00';
      addedRow.getCell(headers.length).numFmt = '0.00';
      for (let i = 0; i < textCells.length; i++) {
        const cell = addedRow.getCell(8 + evaluators.length + i + 1);
        cell.alignment = { wrapText: true, vertical: 'top' };
      }
    }

    sheet.columns.forEach((col) => {
      col.width = 20;
    });
    sheet.getColumn(1).width = 10;
    sheet.getColumn(6).width = 10;
    sheet.getColumn(7).width = 10;
  }
}
