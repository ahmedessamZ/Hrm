import { Injectable, Logger } from '@nestjs/common';
import { ConfidentialClientApplication } from '@azure/msal-node';
import dayjs from 'dayjs';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { encrypt, decrypt } from '../../common/utils/encryption.util';
import type { UpdateAzureSettingsDto } from '@hrm/dto';

export interface AzureConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  ssoEnabledAt: Date | null;
  gracePeriodDays: number;
}

const SETTING_KEYS = [
  'azure_tenant_id',
  'azure_client_id',
  'azure_client_secret',
  'azure_redirect_uri',
  'azure_sso_enabled_at',
  'azure_grace_period_days',
] as const;

const TOKEN_MASK = '********' as const;

@Injectable()
export class AzureSettingsService {
  private readonly logger = new Logger(AzureSettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async getAzureConfig(): Promise<AzureConfig | null> {
    const rows = await this.prisma.setting.findMany({
      where: { key: { in: [...SETTING_KEYS] } },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const tenantId = map.get('azure_tenant_id') ?? null;
    const clientId = map.get('azure_client_id') ?? null;
    const secretCipher = map.get('azure_client_secret') ?? null;

    if (!tenantId || !clientId || !secretCipher) return null;

    let clientSecret: string;
    try {
      clientSecret = decrypt(secretCipher);
    } catch (err) {
      this.logger.error(`Failed to decrypt azure_client_secret: ${String(err)}`);
      return null;
    }

    const redirectUri =
      map.get('azure_redirect_uri') ?? `${process.env['FRONTEND_URL'] ?? 'http://localhost:3000'}/auth/azure/callback`;
    const ssoEnabledAtRaw = map.get('azure_sso_enabled_at') ?? null;
    const ssoEnabledAt = ssoEnabledAtRaw ? new Date(ssoEnabledAtRaw) : null;
    const gracePeriodDays = parseInt(map.get('azure_grace_period_days') ?? '30', 10);

    return { tenantId, clientId, clientSecret, redirectUri, ssoEnabledAt, gracePeriodDays };
  }

  async getMaskedSettings(): Promise<{
    tenantId: string | null;
    clientId: string | null;
    clientSecret: '********' | null;
    redirectUri: string | null;
    ssoEnabledAt: string | null;
    gracePeriodDays: number;
    connectionStatus: 'connected' | 'disconnected' | 'error' | null;
  }> {
    const rows = await this.prisma.setting.findMany({
      where: { key: { in: [...SETTING_KEYS] } },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const secretRaw = map.get('azure_client_secret') ?? null;
    const clientSecret: '********' | null = secretRaw && secretRaw !== '' ? TOKEN_MASK : null;

    return {
      tenantId: map.get('azure_tenant_id') ?? null,
      clientId: map.get('azure_client_id') ?? null,
      clientSecret,
      redirectUri: map.get('azure_redirect_uri') ?? null,
      ssoEnabledAt: map.get('azure_sso_enabled_at') ?? null,
      gracePeriodDays: parseInt(map.get('azure_grace_period_days') ?? '30', 10),
      connectionStatus: null,
    };
  }

  async saveAzureSettings(dto: UpdateAzureSettingsDto): Promise<void> {
    const updates: Array<{ key: string; value: string }> = [
      { key: 'azure_tenant_id', value: dto.tenantId },
      { key: 'azure_client_id', value: dto.clientId },
    ];

    if (dto.clientSecret) {
      updates.push({ key: 'azure_client_secret', value: encrypt(dto.clientSecret) });
    }
    if (dto.redirectUri) {
      updates.push({ key: 'azure_redirect_uri', value: dto.redirectUri });
    }
    if (dto.gracePeriodDays !== undefined) {
      updates.push({ key: 'azure_grace_period_days', value: String(dto.gracePeriodDays) });
    }

    await Promise.all(
      updates.map((u) =>
        this.prisma.setting.upsert({
          where: { key: u.key },
          create: { id: this.idGen.generate(), key: u.key, value: u.value },
          update: { value: u.value },
        }),
      ),
    );
  }

  async markSsoEnabled(): Promise<void> {
    await this.prisma.setting.upsert({
      where: { key: 'azure_sso_enabled_at' },
      create: { id: this.idGen.generate(), key: 'azure_sso_enabled_at', value: new Date().toISOString() },
      update: { value: new Date().toISOString() },
    });
  }

  getMsalClient(config: AzureConfig): ConfidentialClientApplication {
    return new ConfidentialClientApplication({
      auth: {
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        authority: `https://login.microsoftonline.com/${config.tenantId}`,
      },
    });
  }

  async resolveLoginMethod(userId: string, userType: 'admin' | 'employee'): Promise<'local' | 'azure' | 'both'> {
    const config = await this.getAzureConfig();
    if (!config || !config.ssoEnabledAt) return 'local';

    const gracePeriodEnd = dayjs(config.ssoEnabledAt).add(config.gracePeriodDays, 'day').toDate();
    const gracePeriodActive = dayjs().isBefore(gracePeriodEnd);

    const mappingField = userType === 'employee' ? { employeeId: userId } : { adminId: userId };
    const hasMapping = await this.prisma.azureUserMapping.findFirst({
      where: mappingField,
      select: { id: true },
    });

    if (!hasMapping) return 'local';
    if (gracePeriodActive) return 'both';
    return 'azure';
  }
}
