import { HttpStatus } from '@nestjs/common';
import { AuditAction, RoundStatus, SubCriteriaType } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service';
import {
  EvaluationExportService,
  sanitizeExcelCell,
} from './evaluation-export.service';

describe('EvaluationExportService', () => {
  let service: EvaluationExportService;
  let prismaMock: {
    scholarshipRound: { findUnique: jest.Mock };
    applicant: { findMany: jest.Mock };
    auditLog: { create: jest.Mock };
  };

  beforeEach(() => {
    prismaMock = {
      scholarshipRound: { findUnique: jest.fn() },
      applicant: { findMany: jest.fn() },
      auditLog: { create: jest.fn().mockResolvedValue({ id: BigInt(1) }) },
    };
    service = new EvaluationExportService(
      prismaMock as unknown as PrismaService,
    );
  });

  describe('sanitizeExcelCell', () => {
    it('should prefix formula characters to prevent Excel Formula Injection', () => {
      expect(sanitizeExcelCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
      expect(sanitizeExcelCell('+1+1')).toBe("'+1+1");
      expect(sanitizeExcelCell('-10')).toBe("'-10");
      expect(sanitizeExcelCell('@cmd')).toBe("'@cmd");
      expect(sanitizeExcelCell('ปกติ')).toBe('ปกติ');
      expect(sanitizeExcelCell(null)).toBe('');
    });
  });

  describe('exportRoundRawScores', () => {
    it('should throw 404 when round does not exist', async () => {
      prismaMock.scholarshipRound.findUnique.mockResolvedValue(null);

      await expect(
        service.exportRoundRawScores(999, {}, 1),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
    });

    it('should throw 400 ROUND_NOT_CLOSED when round is not CLOSED', async () => {
      prismaMock.scholarshipRound.findUnique.mockResolvedValue({
        id: 1,
        name: 'ทุนปี 2569',
        academicYear: 2569,
        semester: 1,
        status: RoundStatus.OPEN,
        criteria: null,
      });

      await expect(
        service.exportRoundRawScores(1, {}, 1),
      ).rejects.toMatchObject({
        status: HttpStatus.BAD_REQUEST,
        errorCode: 'ROUND_NOT_CLOSED',
      });
      expect(prismaMock.applicant.findMany).not.toHaveBeenCalled();
    });

    it('should build a valid 2-sheet Excel workbook for CLOSED rounds and log audit', async () => {
      prismaMock.scholarshipRound.findUnique.mockResolvedValue({
        id: 5,
        name: 'ทุนขาดแคลนทุนทรัพย์',
        academicYear: 2569,
        semester: 1,
        status: RoundStatus.CLOSED,
        criteria: {
          id: 10,
          name: 'เกณฑ์มาตรฐาน',
          targetScore: 100,
          subCriteria: [
            {
              id: 101,
              title: 'ความจำเป็น',
              type: SubCriteriaType.SCORED,
              maxScore: 60,
              allowComment: true,
            },
            {
              id: 102,
              title: 'ความเห็นเพิ่มเติม',
              type: SubCriteriaType.TEXT,
              maxScore: null,
              allowComment: false,
            },
          ],
        },
      });

      prismaMock.applicant.findMany.mockResolvedValue([
        {
          id: 1,
          studentCode: '653040001-1',
          titlePrefix: 'นางสาว',
          firstName: 'กัญญา',
          lastName: 'วงศ์สุวรรณ',
          faculty: 'วิศวกรรมศาสตร์',
          major: 'วิศวกรรมคอมพิวเตอร์',
          studyYear: 3,
          gpa: '3.82',
          evaluations: [
            {
              totalScore: 55,
              submittedAt: new Date('2026-12-01T03:15:00.000Z'),
              evaluator: {
                id: 20,
                name: 'อ.สมชาย',
                email: 'somchai@kku.ac.th',
              },
              items: [
                {
                  subCriteriaId: 101,
                  score: 55,
                  comment: '=HYPERLINK("http://evil.example")',
                  textValue: null,
                },
                {
                  subCriteriaId: 102,
                  score: null,
                  comment: null,
                  textValue: 'สมควรได้รับทุน',
                },
              ],
            },
          ],
        },
      ]);

      const result = await service.exportRoundRawScores(
        5,
        { faculty: 'วิศวกรรมศาสตร์' },
        99,
      );

      expect(result.filename).toMatch(
        /^raw-scores-round-5-\d{4}-\d{2}-\d{2}\.xlsx$/,
      );
      expect(Buffer.isBuffer(result.buffer)).toBe(true);

      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(result.buffer as unknown as ArrayBuffer);

      const rawSheet = workbook.getWorksheet('Raw Scores');
      const sumSheet = workbook.getWorksheet('Summary');
      expect(rawSheet).toBeDefined();
      expect(sumSheet).toBeDefined();

      // Raw Scores: row 1 header, row 2 data
      expect(rawSheet!.getRow(1).getCell(11).value).toBe(
        'ความจำเป็น (เต็ม 60)',
      );
      expect(rawSheet!.getRow(1).getCell(12).value).toBe(
        'ความเห็น: ความจำเป็น',
      );
      expect(rawSheet!.getRow(1).getCell(13).value).toBe(
        'ความเห็นเพิ่มเติม (ข้อความ)',
      );
      expect(rawSheet!.getRow(1).getCell(14).value).toBe('คะแนนรวม (เต็ม 100)');

      expect(rawSheet!.getRow(2).getCell(2).value).toBe('653040001-1');
      expect(rawSheet!.getRow(2).getCell(11).value).toBe(55);
      expect(rawSheet!.getRow(2).getCell(12).value).toBe(
        '\'=HYPERLINK("http://evil.example")',
      );
      expect(rawSheet!.getRow(2).getCell(13).value).toBe('สมควรได้รับทุน');
      expect(rawSheet!.getRow(2).getCell(14).value).toBe(55);

      // Summary: row 2 data
      expect(sumSheet!.getRow(2).getCell(1).value).toBe(1);
      expect(sumSheet!.getRow(2).getCell(8).value).toBe(1);
      expect(sumSheet!.getRow(2).getCell(9).value).toBe(55);
      expect(sumSheet!.getRow(2).getCell(10).value).toBe(55);

      // AuditLog
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith({
        data: {
          actorId: 99,
          action: AuditAction.EXPORT_EVALUATION_REPORT,
          entityType: 'ScholarshipRound',
          entityId: '5',
          roundId: 5,
          detail: {
            reportType: 'RAW_SCORES_EXCEL',
            faculty: 'วิศวกรรมศาสตร์',
            applicantCount: 1,
            evaluationCount: 1,
          },
        },
      });
    });
  });
});
