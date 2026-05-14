import { AzureSettingsService } from '../services/azure-settings.service';

const mockPrisma = {
  setting: {
    findMany: jest.fn(),
    upsert: jest.fn(),
  },
  azureUserMapping: {
    findFirst: jest.fn(),
  },
};

const mockEncrypt = jest.fn((v: string) => `enc:${v}`);
const mockDecrypt = jest.fn((v: string) => v.replace('enc:', ''));

jest.mock('../../common/utils/encryption.util', () => ({
  encrypt: (v: string) => mockEncrypt(v),
  decrypt: (v: string) => mockDecrypt(v),
}));

function makeService(): AzureSettingsService {
  return new AzureSettingsService(mockPrisma as never, { generate: () => 'generated-id' } as never);
}

const configRows = [
  { key: 'azure_tenant_id', value: 'tenant-123' },
  { key: 'azure_client_id', value: 'client-abc' },
  { key: 'azure_client_secret', value: 'enc:secret-xyz' },
  { key: 'azure_redirect_uri', value: 'https://app.example.com/auth/azure/callback' },
  { key: 'azure_grace_period_days', value: '14' },
  { key: 'azure_sso_enabled_at', value: null },
];

describe('AzureSettingsService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('getAzureConfig', () => {
    it('returns null when no azure settings are saved', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([]);
      const svc = makeService();
      const result = await svc.getAzureConfig();
      expect(result).toBeNull();
    });

    it('returns null when tenant_id is missing', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([{ key: 'azure_client_id', value: 'abc' }]);
      const svc = makeService();
      const result = await svc.getAzureConfig();
      expect(result).toBeNull();
    });

    it('returns decrypted config when all required fields are present', async () => {
      mockPrisma.setting.findMany.mockResolvedValue(configRows);
      const svc = makeService();
      const result = await svc.getAzureConfig();
      expect(result).not.toBeNull();
      expect(result?.tenantId).toBe('tenant-123');
      expect(result?.clientId).toBe('client-abc');
      expect(result?.gracePeriodDays).toBe(14);
    });
  });

  describe('getMaskedSettings', () => {
    it('returns clientSecret as ******** when set', async () => {
      mockPrisma.setting.findMany.mockResolvedValue(configRows);
      const svc = makeService();
      const result = await svc.getMaskedSettings();
      expect(result.clientSecret).toBe('********');
    });

    it('returns null for clientSecret when not set', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([
        { key: 'azure_tenant_id', value: 'tenant-123' },
        { key: 'azure_client_id', value: 'client-abc' },
      ]);
      const svc = makeService();
      const result = await svc.getMaskedSettings();
      expect(result.clientSecret).toBeNull();
    });
  });

  describe('resolveLoginMethod', () => {
    it('returns local when azure config is not set up', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([]); // no config → getAzureConfig returns null
      const svc = makeService();
      const result = await svc.resolveLoginMethod('user-1', 'employee');
      expect(result).toBe('local');
    });

    it('returns local when user has no AzureUserMapping', async () => {
      const enabledAt = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
      mockPrisma.setting.findMany.mockResolvedValue([
        ...configRows.filter((r) => r.value !== null),
        { key: 'azure_sso_enabled_at', value: enabledAt },
        { key: 'azure_grace_period_days', value: '14' },
      ]);
      mockPrisma.azureUserMapping.findFirst.mockResolvedValue(null); // no mapping
      const svc = makeService();
      const result = await svc.resolveLoginMethod('user-1', 'employee');
      expect(result).toBe('local');
    });

    it('returns both during grace period when user has a mapping', async () => {
      const enabledAt = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
      mockPrisma.setting.findMany.mockResolvedValue([
        ...configRows.filter((r) => r.value !== null),
        { key: 'azure_sso_enabled_at', value: enabledAt },
        { key: 'azure_grace_period_days', value: '14' },
      ]);
      mockPrisma.azureUserMapping.findFirst.mockResolvedValue({ id: 'map-1' });
      const svc = makeService();
      const result = await svc.resolveLoginMethod('user-1', 'employee');
      expect(result).toBe('both');
    });

    it('returns azure after grace period expires', async () => {
      const enabledAt = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString();
      mockPrisma.setting.findMany.mockResolvedValue([
        ...configRows.filter((r) => r.value !== null),
        { key: 'azure_sso_enabled_at', value: enabledAt },
        { key: 'azure_grace_period_days', value: '14' },
      ]);
      mockPrisma.azureUserMapping.findFirst.mockResolvedValue({ id: 'map-1' });
      const svc = makeService();
      const result = await svc.resolveLoginMethod('user-1', 'employee');
      expect(result).toBe('azure');
    });

    it('returns azure immediately when grace_period_days is 0', async () => {
      const enabledAt = new Date(Date.now() - 1 * 60 * 1000).toISOString();
      mockPrisma.setting.findMany.mockResolvedValue([
        ...configRows.filter((r) => r.value !== null),
        { key: 'azure_sso_enabled_at', value: enabledAt },
        { key: 'azure_grace_period_days', value: '0' },
      ]);
      mockPrisma.azureUserMapping.findFirst.mockResolvedValue({ id: 'map-1' });
      const svc = makeService();
      const result = await svc.resolveLoginMethod('user-1', 'employee');
      expect(result).toBe('azure');
    });
  });

  describe('saveAzureSettings', () => {
    it('encrypts clientSecret before upsert', async () => {
      mockPrisma.setting.upsert.mockResolvedValue({});
      const svc = makeService();
      await svc.saveAzureSettings({
        tenantId: 'tenant-123',
        clientId: 'client-abc',
        clientSecret: 'plain-secret',
        redirectUri: null,
        gracePeriodDays: 7,
      } as never);
      const calls = mockPrisma.setting.upsert.mock.calls as unknown as Array<[{ where: { key: string }; create: { value: string } }]>;
      const secretCall = calls.find((c) => c[0].where.key === 'azure_client_secret');
      expect(secretCall).toBeDefined();
      expect(secretCall?.[0].create.value).toContain('enc:');
    });

    it('skips secret upsert when clientSecret is null', async () => {
      mockPrisma.setting.upsert.mockResolvedValue({});
      const svc = makeService();
      await svc.saveAzureSettings({
        tenantId: 'tenant-new',
        clientId: 'client-new',
        clientSecret: null,
        redirectUri: null,
        gracePeriodDays: 7,
      } as never);
      const calls = mockPrisma.setting.upsert.mock.calls as unknown as Array<[{ where: { key: string } }]>;
      const secretCall = calls.find((c) => c[0].where.key === 'azure_client_secret');
      expect(secretCall).toBeUndefined();
    });
  });
});
