import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Req,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { UserRole } from '../generated/prisma/client';
import {
  RoleDispatchGuard,
  type RequestWithResolvedRole,
} from '../common/guards/role-dispatch.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { EvaluationResultsQueryDto } from './dto/evaluation-results-query.dto';
import { ExportRawScoresQueryDto } from './dto/export-raw-scores-query.dto';
import {
  ApplicantEvaluationResultsResponse,
  EvaluationResultsService,
  RoundEvaluationResultsResponse,
} from './evaluation-results.service';
import { EvaluationExportService } from './evaluation-export.service';

@Controller()
export class EvaluationResultsController {
  constructor(
    private readonly evaluationResultsService: EvaluationResultsService,
    private readonly evaluationExportService: EvaluationExportService,
  ) {}

  /**
   * GET /api/v1/scholarship-rounds/:roundId/evaluation-results/export-raw
   * ส่งออกคะแนนดิบการประเมินเป็นไฟล์ Excel (.xlsx) สำหรับ Admin (เฉพาะรอบที่ CLOSED แล้ว)
   */
  @Get('scholarship-rounds/:roundId/evaluation-results/export-raw')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async exportRawScores(
    @Param('roundId', ParseIntPipe) roundId: number,
    @Query() query: ExportRawScoresQueryDto,
    @Res() res: Response,
    @Req() request?: RequestWithResolvedRole,
  ): Promise<void> {
    const { buffer, filename } =
      await this.evaluationExportService.exportRoundRawScores(
        roundId,
        query,
        request?.user?.id,
      );

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(filename)}"`,
    );
    res.send(buffer);
  }

  /**
   * GET /api/v1/scholarship-rounds/:roundId/evaluation-results
   * แสดงตารางคะแนนรวมเฉลี่ย Real-time, จำนวน Submitted, และอันดับ Tie-break (BR-SCR-05) สำหรับ Admin
   */
  @Get('scholarship-rounds/:roundId/evaluation-results')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async getRoundEvaluationResults(
    @Param('roundId', ParseIntPipe) roundId: number,
    @Query() query: EvaluationResultsQueryDto,
  ): Promise<RoundEvaluationResultsResponse> {
    return this.evaluationResultsService.getRoundEvaluationResults(
      roundId,
      query,
    );
  }

  /**
   * GET /api/v1/applicants/:applicantId/evaluation-results
   * รายละเอียดคะแนนรายผู้ประเมิน, Comment, Text value เฉพาะผลที่มีสถานะ SUBMITTED สำหรับ Admin (FR-SCR-06, E9)
   */
  @Get('applicants/:applicantId/evaluation-results')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async getApplicantEvaluationResults(
    @Param('applicantId', ParseIntPipe) applicantId: number,
  ): Promise<ApplicantEvaluationResultsResponse> {
    return this.evaluationResultsService.getApplicantEvaluationResults(
      applicantId,
    );
  }
}
