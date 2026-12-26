import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Headers,
  ParseIntPipe,
  UsePipes,
  ValidationPipe,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { RoundsService } from './rounds.service';
import {
  CreateScholarshipRoundDto,
  UpdateScholarshipRoundDto,
  LinkCriteriaDto,
  UpdateRoundCriteriaOptionsDto,
  CloseRoundDto,
  ReopenRoundDto,
  AssignRoundEvaluatorsDto,
} from './dto/round.dto';
import {
  SetBudgetDto,
  SaveAllocationsDto,
  UpdateAllocationOptionsDto,
  UpdateRoundQuotaDto,
} from './dto/allocation.dto';
import { RoundStatus, UserRole } from '../generated/prisma/client';
import {
  RoleDispatchGuard,
  type RequestWithResolvedRole,
} from '../common/guards/role-dispatch.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { EvaluationReadService } from '../evaluation/evaluation-read.service';

@Controller('scholarship-rounds')
export class RoundsController {
  constructor(
    private readonly roundsService: RoundsService,
    private readonly evaluationReadService: EvaluationReadService,
  ) {}

  @Get()
  @UseGuards(RoleDispatchGuard)
  async findAll(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('academicYear') academicYear?: number,
    @Query('semester') semester?: number,
    @Query('status') status?: RoundStatus,
    @Headers('x-user-role') roleHeader?: string,
    @Query('userRole') roleQuery?: string,
    @Req() request?: RequestWithResolvedRole,
    @Query('includeClosed') includeClosed?: string,
  ) {
    const resolvedRole = request?.resolvedRole;
    const userRole = resolvedRole || roleHeader || roleQuery;
    return this.roundsService.findAll({
      page,
      limit,
      search,
      academicYear,
      semester,
      status,
      includeClosed: includeClosed === 'true',
      userRole,
      userId: request?.user?.id,
    });
  }

  @Post()
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async create(@Body() dto: CreateScholarshipRoundDto) {
    return this.roundsService.create(dto);
  }

  @Get(':id')
  @UseGuards(RoleDispatchGuard)
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-user-role') roleHeader?: string,
    @Query('userRole') roleQuery?: string,
    @Req() request?: RequestWithResolvedRole,
  ): Promise<unknown> {
    const resolvedRole = request?.resolvedRole;

    if (resolvedRole === 'ADMIN') {
      const userRole = roleHeader || roleQuery || 'ADMIN';
      return this.roundsService.findOne(id, userRole);
    }

    return this.evaluationReadService.getRoundForEvaluator(
      id,
      request?.user?.id,
    );
  }

  @Patch(':id')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateScholarshipRoundDto,
  ) {
    return this.roundsService.update(id, dto);
  }

  @Patch(':id/criteria')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async linkCriteria(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: LinkCriteriaDto,
  ) {
    return this.roundsService.linkCriteria(id, dto);
  }

  @Patch(':id/criteria/options')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async updateCriteriaOptions(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRoundCriteriaOptionsDto,
    @Req() request?: RequestWithResolvedRole,
  ) {
    const actorId = request?.user?.id;
    return this.roundsService.updateCriteriaOptions(id, dto, actorId);
  }

  @Get(':id/open-check')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async checkOpenReadiness(@Param('id', ParseIntPipe) id: number) {
    return this.roundsService.checkOpenReadiness(id);
  }

  @Post(':id/open')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async openRound(@Param('id', ParseIntPipe) id: number) {
    return this.roundsService.openRound(id);
  }

  @Get(':id/close-check')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async checkCloseStatus(@Param('id', ParseIntPipe) id: number) {
    return this.roundsService.checkCloseStatus(id);
  }

  @Post(':id/close')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async closeRound(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CloseRoundDto,
  ) {
    return this.roundsService.closeRound(id, dto);
  }

  @Post(':id/reopen')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async reopenRound(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReopenRoundDto,
    @Req() request?: RequestWithResolvedRole,
  ) {
    const actorId = request?.user?.id;
    return this.roundsService.reopenRound(id, dto, actorId);
  }

  @Get(':id/allocation')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async getAllocation(@Param('id', ParseIntPipe) id: number) {
    return this.roundsService.getAllocationSummary(id);
  }

  @Put(':id/allocation/options')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async updateAllocationOptions(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAllocationOptionsDto,
    @Req() request?: RequestWithResolvedRole,
  ) {
    const actorId = request?.user?.id;
    return this.roundsService.updateAllocationAmountOptions(id, dto, actorId);
  }

  @Post(':id/allocation/budget')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async setBudget(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetBudgetDto,
    @Req() request?: RequestWithResolvedRole,
  ) {
    const actorId = request?.user?.id;
    return this.roundsService.setRoundBudget(id, dto, actorId);
  }

  @Put(':id/allocation/quota')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async updateQuota(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRoundQuotaDto,
    @Req() request?: RequestWithResolvedRole,
  ) {
    const actorId = request?.user?.id;
    return this.roundsService.updateRoundQuota(id, dto, actorId);
  }

  @Put(':id/allocation/items')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async saveAllocations(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SaveAllocationsDto,
    @Req() request?: RequestWithResolvedRole,
  ) {
    const actorId = request?.user?.id;
    return this.roundsService.saveAllocations(id, dto, actorId);
  }

  @Post(':id/allocation/finalize')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async finalizeAllocation(
    @Param('id', ParseIntPipe) id: number,
    @Req() request?: RequestWithResolvedRole,
  ) {
    const actorId = request?.user?.id;
    return this.roundsService.finalizeAllocation(id, actorId);
  }

  @Post(':id/allocation/reopen')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async reopenAllocation(
    @Param('id', ParseIntPipe) id: number,
    @Req() request?: RequestWithResolvedRole,
  ) {
    const actorId = request?.user?.id;
    return this.roundsService.reopenAllocation(id, actorId);
  }

  @Put(':id/evaluators')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async assignEvaluators(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignRoundEvaluatorsDto,
    @Req() request?: RequestWithResolvedRole,
  ) {
    return this.roundsService.assignEvaluators(
      id,
      dto.evaluatorIds,
      request?.user?.id,
    );
  }

  @Delete(':id')
  @UseGuards(RoleDispatchGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async deleteRound(
    @Param('id', ParseIntPipe) id: number,
    @Req() request?: RequestWithResolvedRole,
  ) {
    const actorId = request?.user?.id;
    return this.roundsService.deleteDraftRound(id, actorId);
  }
}
