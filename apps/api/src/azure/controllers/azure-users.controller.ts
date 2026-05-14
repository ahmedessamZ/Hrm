import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../../rbac/constants/permissions';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { DeactivateAzureUserSchema, PatchLicensesSchema, PatchManagerSchema } from '@hrm/dto';
import type { DeactivateAzureUserDto, PatchLicensesDto, PatchManagerDto } from '@hrm/dto';
import type { AuthUser } from '../../auth/interfaces/auth-user.interface';
import { AzureUserService } from '../services/azure-user.service';
import { AzureGraphService } from '../services/azure-graph.service';
import { PrismaService } from '../../prisma/prisma.service';
import { serializeAzureUserMapping } from '../serializers/azure-user-mapping.serializer';

@Controller('admin/azure')
@UseGuards(AdminGuard, PermissionsGuard)
export class AzureUsersController {
  constructor(
    private readonly userService: AzureUserService,
    private readonly graphService: AzureGraphService,
    private readonly prisma: PrismaService,
  ) {}

  // ── User list & detail ────────────────────────────────────────────────────

  @Get('users')
  @Permissions(PERMISSIONS.AZURE_USERS_VIEW)
  async listUsers(
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    const where: Record<string, unknown> = {};
    if (employeeId) {
      where['employeeId'] = employeeId;
    } else if (search) {
      where['OR'] = [
        { azureUpn: { contains: search, mode: 'insensitive' as const } },
        { employee: { name: { contains: search, mode: 'insensitive' as const } } },
      ];
    }

    const [mappings, total] = await Promise.all([
      this.prisma.azureUserMapping.findMany({
        where,
        include: { employee: { include: { department: true, position: true } } },
        skip,
        take: limitNum,
        orderBy: { azureUpn: 'asc' },
      }),
      this.prisma.azureUserMapping.count({ where }),
    ]);

    return {
      messageKey: 'azure.users_retrieved',
      data: mappings.map((m) => serializeAzureUserMapping(m, m.employee ?? undefined)),
      meta: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
    };
  }

  @Get('users-list')
  @Permissions(PERMISSIONS.AZURE_USERS_VIEW)
  async listUsersPicker(
    @Query('search') search?: string,
    @Query('accountEnabled') accountEnabled = 'true',
  ) {
    const enabled = accountEnabled === 'true' ? true : undefined;
    const users = await this.graphService.listUsers(search, enabled);
    return {
      messageKey: 'azure.users_retrieved',
      data: users.map((u) => ({
        azure_object_id: u.id,
        upn: u.userPrincipalName,
        display_name: u.displayName,
        account_enabled: u.accountEnabled,
      })),
    };
  }

  @Get('users/:mappingId')
  @Permissions(PERMISSIONS.AZURE_USERS_VIEW)
  async getUser(@Param('mappingId') mappingId: string) {
    const mapping = await this.prisma.azureUserMapping.findUnique({
      where: { id: mappingId },
      include: { employee: { include: { department: true, position: true } } },
    });
    if (!mapping) throw new NotFoundException({ messageKey: 'azure.user_mapping_not_found' });

    const graphUser = await this.graphService.getUser(mapping.azureObjectId).catch(() => null);
    const managerId = await this.graphService.getManager(mapping.azureObjectId).catch(() => null);

    return {
      messageKey: 'azure.user_retrieved',
      data: serializeAzureUserMapping(mapping, mapping.employee ?? undefined, graphUser ?? undefined, managerId),
    };
  }

  @Get('users/:mappingId/direct-reports')
  @Permissions(PERMISSIONS.AZURE_USERS_VIEW)
  async getDirectReports(@Param('mappingId') mappingId: string) {
    const mapping = await this.prisma.azureUserMapping.findUnique({ where: { id: mappingId } });
    if (!mapping) throw new NotFoundException({ messageKey: 'azure.user_mapping_not_found' });

    const reports = await this.graphService.listDirectReports(mapping.azureObjectId);
    return {
      messageKey: 'azure.users_retrieved',
      data: reports.map((r) => ({
        azure_object_id: r.id,
        upn: r.userPrincipalName,
        display_name: r.displayName,
      })),
    };
  }

  // ── Shared mailboxes ──────────────────────────────────────────────────────

  @Get('shared-mailboxes')
  @Permissions(PERMISSIONS.AZURE_USERS_VIEW)
  async listSharedMailboxes() {
    const mailboxes = await this.graphService.listSharedMailboxes();
    return {
      messageKey: 'azure.users_retrieved',
      data: mailboxes.map((m) => ({
        id: m.id,
        display_name: m.displayName,
        primary_smtp_address: m.mail,
      })),
    };
  }

  // ── Deactivation ──────────────────────────────────────────────────────────

  @Post('users/:mappingId/deactivate')
  @Permissions(PERMISSIONS.AZURE_USERS_MANAGE)
  async deactivateUser(
    @Param('mappingId') mappingId: string,
    @Body(new ZodValidationPipe(DeactivateAzureUserSchema)) dto: DeactivateAzureUserDto,
    @CurrentUser() actor: AuthUser,
  ) {
    const result = await this.userService.deactivate(mappingId, dto, actor.id);
    const allSucceeded = result.steps.every((s) => s.status !== 'failed');
    return {
      messageKey: allSucceeded ? 'azure.deactivation_completed' : 'azure.deactivation_partial',
      data: result,
    };
  }

  // ── License management ────────────────────────────────────────────────────

  @Get('license-skus')
  @Permissions(PERMISSIONS.AZURE_USERS_VIEW)
  async listLicenseSkus() {
    const skus = await this.graphService.listSubscribedSkus();
    return {
      messageKey: 'azure.users_retrieved',
      data: skus.map((s) => ({
        sku_id: s.skuId,
        sku_part_number: s.skuPartNumber,
        display_name: s.displayName ?? s.skuPartNumber,
        prepaid_enabled: s.prepaidUnits.enabled,
        consumed: s.consumedUnits,
        remaining: Math.max(0, s.prepaidUnits.enabled - s.consumedUnits),
      })),
    };
  }

  @Patch('users/:mappingId/licenses')
  @Permissions(PERMISSIONS.AZURE_USERS_MANAGE)
  async updateLicenses(
    @Param('mappingId') mappingId: string,
    @Body(new ZodValidationPipe(PatchLicensesSchema)) dto: PatchLicensesDto,
    @CurrentUser() actor: AuthUser,
  ) {
    const result = await this.userService.manageLicenses(
      mappingId,
      dto.addLicenses,
      dto.removeLicenses,
      actor.id,
    );
    return { messageKey: 'azure.licenses_updated', data: result };
  }

  // ── Manager management ────────────────────────────────────────────────────

  @Patch('users/:mappingId/manager')
  @Permissions(PERMISSIONS.AZURE_USERS_MANAGE)
  async updateManager(
    @Param('mappingId') mappingId: string,
    @Body(new ZodValidationPipe(PatchManagerSchema)) dto: PatchManagerDto,
    @CurrentUser() actor: AuthUser,
  ) {
    const result = await this.userService.updateManager(
      mappingId,
      dto.newManagerAzureObjectId ?? null,
      actor.id,
    );
    const messageKey = result.newManagerUpn ? 'azure.manager_updated' : 'azure.manager_removed';
    return { messageKey, data: { updated: result.updated, new_manager_upn: result.newManagerUpn } };
  }

  // ── HRM termination retry ─────────────────────────────────────────────────

  @Patch('users/:mappingId/hrm-terminate')
  @Permissions(PERMISSIONS.AZURE_USERS_MANAGE)
  async retryHrmTermination(
    @Param('mappingId') mappingId: string,
    @CurrentUser() actor: AuthUser,
  ) {
    const result = await this.userService.terminateEmployee(mappingId, actor.id);
    return { messageKey: 'azure.hrm_termination_retried', data: result };
  }

  // ── Audit logs ────────────────────────────────────────────────────────────

  @Get('audit-logs')
  @Permissions(PERMISSIONS.AZURE_USERS_VIEW)
  async listAuditLogs(
    @Query('mappingId') mappingId?: string,
    @Query('operation') operation?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const where = {
      ...(mappingId ? { mappingId } : {}),
      ...(operation ? { operation: operation as never } : {}),
    };
    const [logs, total] = await Promise.all([
      this.prisma.azureAuditLog.findMany({
        where,
        include: { actorAdmin: { select: { id: true, name: true } } },
        skip,
        take: limitNum,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.azureAuditLog.count({ where }),
    ]);
    return {
      messageKey: 'azure.audit_logs_retrieved',
      data: logs.map((l) => ({
        id: l.id,
        actor_admin: { id: l.actorAdmin?.id ?? 'system', name: l.actorAdmin?.name ?? 'System' },
        target_upn: l.targetUpn,
        operation: l.operation,
        details: l.details,
        graph_request_id: l.graphRequestId,
        created_at: l.createdAt.toISOString(),
      })),
      meta: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
    };
  }
}
