import { randomInt } from 'crypto';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { TokenService } from '../../auth/services/token.service';
import { AzureGraphService } from './azure-graph.service';
import { AzureAuditService } from './azure-audit.service';
import { TokenBlacklistService } from './token-blacklist.service';
import { wouldCreateCycle } from '../utils/cycle-detection.util';
import type { DeactivateAzureUserDto } from '@hrm/dto';
import type { DeactivationStepResult } from '@hrm/types';

const ACCESS_TOKEN_TTL_MS = 900_000; // 15 min — max possible remaining lifetime

// ── Deactivation ────────────────────────────────────────────────────────────

export interface DeactivationResult {
  steps: DeactivationStepResult[];
  auditLogId: string;
}

// ── Provisioning ────────────────────────────────────────────────────────────

export interface ProvisioningResult {
  azureUser: {
    objectId: string;
    upn: string;
    tempPassword: string | null;
    inviteSent: boolean;
  };
  steps: DeactivationStepResult[];
}

// ── License management ──────────────────────────────────────────────────────

export interface LicenseUpdateResult {
  added: string[];
  removed: string[];
  failed: Array<{ sku_id: string; reason: string }>;
}

// ── Manager update ──────────────────────────────────────────────────────────

export interface ManagerUpdateResult {
  updated: boolean;
  newManagerUpn: string | null;
}

@Injectable()
export class AzureUserService {
  private readonly logger = new Logger(AzureUserService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
    private readonly graphService: AzureGraphService,
    private readonly auditService: AzureAuditService,
    private readonly blacklistService: TokenBlacklistService,
    private readonly tokenService: TokenService,
  ) {}

  // ── Deactivate ─────────────────────────────────────────────────────────────

  async deactivate(
    mappingId: string,
    dto: DeactivateAzureUserDto,
    actorAdminId: string,
  ): Promise<DeactivationResult> {
    const mapping = await this.prisma.azureUserMapping.findUnique({
      where: { id: mappingId },
      include: { employee: true },
    });
    if (!mapping) throw new NotFoundException({ messageKey: 'azure.user_mapping_not_found' });

    // Verify target is not already disabled
    const graphUser = await this.graphService.getUser(mapping.azureObjectId);
    if (!graphUser.accountEnabled) {
      throw new BadRequestException({ messageKey: 'azure.user_already_deactivated' });
    }

    // Validate replacement manager (if reassigning direct reports)
    if (dto.reassignDirectReports && dto.replacementManagerAzureObjectId) {
      const replacement = await this.graphService.getUser(dto.replacementManagerAzureObjectId);
      if (!replacement.accountEnabled) {
        throw new BadRequestException({ messageKey: 'azure.replacement_manager_disabled' });
      }
      // Replacement must not be a direct report of the user
      const directReports = await this.graphService.listDirectReports(mapping.azureObjectId);
      const isDirectReport = directReports.some((r) => r.id === dto.replacementManagerAzureObjectId);
      if (isDirectReport) {
        throw new BadRequestException({ messageKey: 'azure.replacement_is_direct_report' });
      }
    }

    const steps: DeactivationStepResult[] = [];

    // Step 1: Forward email
    if (dto.forwardEmail && dto.forwardingMailboxAddresses?.length) {
      for (const address of dto.forwardingMailboxAddresses) {
        try {
          await this.graphService.setMailboxForwarding(mapping.azureObjectId, address);
          steps.push({ name: 'forward_email', status: 'success', error: null });
        } catch (err) {
          steps.push({ name: 'forward_email', status: 'failed', error: String(err) });
        }
      }
    } else {
      steps.push({ name: 'forward_email', status: 'skipped', error: null });
    }

    // Step 2: Reassign direct reports
    if (dto.reassignDirectReports && dto.replacementManagerAzureObjectId) {
      let directReports: Array<{ id: string; userPrincipalName: string; displayName: string }>;
      try {
        directReports = await this.graphService.listDirectReports(mapping.azureObjectId);
      } catch {
        directReports = [];
      }

      if (directReports.length === 0) {
        steps.push({ name: 'reassign_direct_reports', status: 'skipped', error: null });
      } else {
        const results = await Promise.allSettled(
          directReports.map((r) =>
            this.graphService.setManager(r.id, dto.replacementManagerAzureObjectId!),
          ),
        );
        const failures = results.filter((r) => r.status === 'rejected');
        if (failures.length === 0) {
          steps.push({ name: 'reassign_direct_reports', status: 'success', error: null });
        } else {
          steps.push({
            name: 'reassign_direct_reports',
            status: 'failed',
            error: `${failures.length} of ${directReports.length} failed`,
          });
        }
      }
    } else {
      steps.push({ name: 'reassign_direct_reports', status: 'skipped', error: null });
    }

    // Step 3: Remove licenses
    if (dto.removeLicenses) {
      try {
        const currentSkuIds = (graphUser.assignedLicenses ?? []).map((l) => l.skuId);
        if (currentSkuIds.length > 0) {
          await this.graphService.assignLicenses(mapping.azureObjectId, [], currentSkuIds);
        }
        steps.push({ name: 'remove_licenses', status: 'success', error: null });
      } catch (err) {
        steps.push({ name: 'remove_licenses', status: 'failed', error: String(err) });
      }
    } else {
      steps.push({ name: 'remove_licenses', status: 'skipped', error: null });
    }

    // Step 4: Disable Azure account (always)
    try {
      await this.graphService.updateUser(mapping.azureObjectId, { accountEnabled: false });
      steps.push({ name: 'disable_account', status: 'success', error: null });
    } catch (err) {
      steps.push({ name: 'disable_account', status: 'failed', error: String(err) });
    }

    // Invalidate active sessions immediately after disabling the account
    if (mapping.employeeId) {
      await this.blacklistService.blacklist(
        `user:${mapping.employeeId}`,
        new Date(Date.now() + ACCESS_TOKEN_TTL_MS),
      );
      await this.tokenService.revokeAllUserTokens(mapping.employeeId, 'employee');
    }

    // Step 5: Terminate HRM employee (always)
    if (mapping.employeeId) {
      try {
        await this.prisma.employee.update({
          where: { id: mapping.employeeId },
          data: { status: 'terminated' as unknown as Prisma.EmployeeUpdateInput['status'] },
        });
        steps.push({ name: 'terminate_hrm', status: 'success', error: null });
      } catch (err) {
        this.logger.error(`Failed to update employee status to terminated: ${String(err)}`);
        steps.push({ name: 'terminate_hrm', status: 'failed', error: String(err) });
      }
    } else {
      steps.push({ name: 'terminate_hrm', status: 'skipped', error: null });
    }

    const auditLogId = await this.auditService.log(
      actorAdminId,
      mapping.azureUpn,
      'deactivate_user',
      mappingId,
      { options: { removeLicenses: dto.removeLicenses, reassignDirectReports: dto.reassignDirectReports, forwardEmail: dto.forwardEmail }, steps } as unknown as Prisma.InputJsonValue,
    );

    return { steps, auditLogId };
  }

  // ── Provision ──────────────────────────────────────────────────────────────

  async provision(
    employeeId: string,
    dto: {
      displayName: string;
      userPrincipalName: string;
      givenName?: string;
      surname?: string;
      usageLocation?: string;
      managerAzureObjectId?: string;
      licenseSkuIds?: string[];
      tempPassword?: string;
    },
    actorAdminId: string,
  ): Promise<ProvisioningResult> {
    const existing = await this.prisma.azureUserMapping.findFirst({ where: { employeeId } });
    if (existing) throw new ConflictException({ messageKey: 'azure.employee_already_mapped' });

    const steps: DeactivationStepResult[] = [];
    const tempPassword = dto.tempPassword ?? this.generateTempPassword();

    const createdUser = await this.graphService.createUser({
      displayName: dto.displayName,
      userPrincipalName: dto.userPrincipalName,
      givenName: dto.givenName,
      surname: dto.surname,
      usageLocation: dto.usageLocation,
      mailNickname: dto.userPrincipalName.split('@')[0] ?? dto.displayName.replace(/\s+/g, ''),
      accountEnabled: true,
      passwordProfile: { password: tempPassword, forceChangePasswordNextSignIn: true },
    });
    steps.push({ name: 'create_user', status: 'success', error: null });

    // Create mapping
    await this.prisma.azureUserMapping.create({
      data: {
        id: this.idGen.generate(),
        azureObjectId: createdUser.id,
        azureUpn: createdUser.userPrincipalName,
        employeeId,
        lastSyncedAt: new Date(),
      },
    });

    const mapping = await this.prisma.azureUserMapping.findFirst({ where: { employeeId } });

    // Set manager (best-effort)
    if (dto.managerAzureObjectId) {
      try {
        await this.graphService.setManager(createdUser.id, dto.managerAzureObjectId);
        steps.push({ name: 'set_manager', status: 'success', error: null });
      } catch (err) {
        steps.push({ name: 'set_manager', status: 'failed', error: String(err) });
      }
    }

    // Assign licenses (best-effort)
    if (dto.licenseSkuIds?.length) {
      try {
        await this.graphService.assignLicenses(createdUser.id, dto.licenseSkuIds, []);
        steps.push({ name: 'assign_licenses', status: 'success', error: null });
      } catch (err) {
        steps.push({ name: 'assign_licenses', status: 'failed', error: String(err) });
      }
    }

    await this.auditService.log(actorAdminId, createdUser.userPrincipalName, 'provision_user', mapping?.id ?? null, { steps } as unknown as Prisma.InputJsonValue);

    return {
      azureUser: {
        objectId: createdUser.id,
        upn: createdUser.userPrincipalName,
        tempPassword,
        inviteSent: false,
      },
      steps,
    };
  }

  // ── Manage licenses ────────────────────────────────────────────────────────

  async manageLicenses(
    mappingId: string,
    addSkuIds: string[],
    removeSkuIds: string[],
    actorAdminId: string,
  ): Promise<LicenseUpdateResult> {
    const mapping = await this.prisma.azureUserMapping.findUnique({ where: { id: mappingId } });
    if (!mapping) throw new NotFoundException({ messageKey: 'azure.user_mapping_not_found' });

    await this.graphService.assignLicenses(mapping.azureObjectId, addSkuIds, removeSkuIds);

    await this.auditService.log(
      actorAdminId,
      mapping.azureUpn,
      addSkuIds.length > 0 ? 'assign_licenses' : 'remove_licenses',
      mappingId,
      { addSkuIds, removeSkuIds },
    );

    return { added: addSkuIds, removed: removeSkuIds, failed: [] };
  }

  // ── Update manager ─────────────────────────────────────────────────────────

  async updateManager(
    mappingId: string,
    newManagerAzureObjectId: string | null,
    actorAdminId: string,
  ): Promise<ManagerUpdateResult> {
    const mapping = await this.prisma.azureUserMapping.findUnique({ where: { id: mappingId } });
    if (!mapping) throw new NotFoundException({ messageKey: 'azure.user_mapping_not_found' });

    if (newManagerAzureObjectId === null) {
      await this.graphService.removeManager(mapping.azureObjectId);
      await this.auditService.log(actorAdminId, mapping.azureUpn, 'remove_manager', mappingId);
      return { updated: true, newManagerUpn: null };
    }

    if (newManagerAzureObjectId === mapping.azureObjectId) {
      throw new BadRequestException({ messageKey: 'azure.manager_self_reference' });
    }

    const manager = await this.graphService.getUser(newManagerAzureObjectId);
    if (!manager.accountEnabled) {
      throw new BadRequestException({ messageKey: 'azure.manager_disabled' });
    }

    const hasCycle = await wouldCreateCycle(
      mapping.azureObjectId,
      newManagerAzureObjectId,
      (id) => this.graphService.getManager(id),
    );
    if (hasCycle) {
      throw new BadRequestException({ messageKey: 'azure.manager_cycle_detected' });
    }

    await this.graphService.setManager(mapping.azureObjectId, newManagerAzureObjectId);

    await this.auditService.log(
      actorAdminId,
      mapping.azureUpn,
      'update_manager',
      mappingId,
      { newManagerAzureObjectId, newManagerUpn: manager.userPrincipalName },
    );

    return { updated: true, newManagerUpn: manager.userPrincipalName };
  }

  // ── Retry HRM termination ──────────────────────────────────────────────────

  async terminateEmployee(
    mappingId: string,
    actorAdminId: string,
  ): Promise<{ terminated: boolean }> {
    const mapping = await this.prisma.azureUserMapping.findUnique({
      where: { id: mappingId },
      include: { employee: true },
    });
    if (!mapping) throw new NotFoundException({ messageKey: 'azure.user_mapping_not_found' });
    if (!mapping.employeeId) throw new BadRequestException({ messageKey: 'azure.user_not_found' });

    await this.prisma.employee.update({
      where: { id: mapping.employeeId },
      data: { status: 'terminated' as unknown as Prisma.EmployeeUpdateInput['status'] },
    });

    await this.auditService.log(
      actorAdminId,
      mapping.azureUpn,
      'deactivate_user',
      mappingId,
      { action: 'hrm_termination_retry' } as unknown as Prisma.InputJsonValue,
    );

    return { terminated: true };
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private generateTempPassword(): string {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
    let pwd = '';
    for (let i = 0; i < 16; i++) {
      pwd += chars[randomInt(chars.length)];
    }
    return pwd;
  }
}
