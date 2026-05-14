import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { SettingService } from '../setting.service';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import {
  encrypt,
  decrypt,
  __resetEncryptionKeyForTests,
  __setEncryptionKeyForTests,
} from '../../common/utils/encryption.util';

const mockPrisma = {
  setting: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
  },
  file: {
    findMany: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockStorage = {
  upload: jest.fn(),
  delete: jest.fn(),
  toFileResource: jest.fn(),
  getUrl: jest.fn(),
};

const sampleFile = (id: string, suffix = '') => ({
  id,
  originalName: `logo${suffix}.png`,
  mimeType: 'image/png',
  size: 1234,
  disk: 'local',
  path: `branding/${id}.png`,
  collection: 'branding',
  metadata: null,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const sampleFileResource = (id: string) => ({
  id,
  url: `https://storage.example.com/${id}.png`,
  original_name: `logo-${id}.png`,
  mime_type: 'image/png',
  size: 1234,
});

describe('SettingService', () => {
  let service: SettingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: mockStorage },
        { provide: IdGeneratorService, useValue: { generate: () => 'generated-id' } },
      ],
    }).compile();

    service = module.get<SettingService>(SettingService);
    jest.clearAllMocks();
  });

  // ── getAll ───────────────────────────────────────────────────────────────

  describe('getAll', () => {
    it('returns full settings object with logos resolved when set', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([
        { key: 'company_name', value: 'Acme' },
        { key: 'logo_light', value: 'file-1' },
        { key: 'logo_dark', value: null },
        { key: 'primary_color', value: '#FF0000' },
        { key: 'timezone', value: 'Africa/Cairo' },
        { key: 'first_day_of_week', value: 'monday' },
        { key: 'date_format', value: 'DD/MM/YYYY' },
      ]);
      const file1 = sampleFile('file-1');
      mockPrisma.file.findMany.mockResolvedValue([file1]);
      mockStorage.toFileResource.mockReturnValue(sampleFileResource('file-1'));

      const result = await service.getAll();

      expect(result.company_name).toBe('Acme');
      expect(result.logo_light).toEqual(sampleFileResource('file-1'));
      expect(result.logo_dark).toBeNull();
      expect(result.primary_color).toBe('#FF0000');
      expect(result.timezone).toBe('Africa/Cairo');
      expect(result.first_day_of_week).toBe('monday');
      expect(result.date_format).toBe('DD/MM/YYYY');
      expect(mockPrisma.file.findMany).toHaveBeenCalledWith({
        where: { id: { in: ['file-1'] } },
      });
    });

    it('returns nulls for both logos when neither is set, with no file lookup', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([
        { key: 'company_name', value: 'My Company' },
        { key: 'logo_light', value: null },
        { key: 'logo_dark', value: null },
        { key: 'primary_color', value: '#3B82F6' },
        { key: 'timezone', value: 'UTC' },
        { key: 'first_day_of_week', value: 'sunday' },
        { key: 'date_format', value: 'YYYY-MM-DD' },
      ]);

      const result = await service.getAll();

      expect(result.logo_light).toBeNull();
      expect(result.logo_dark).toBeNull();
      expect(mockPrisma.file.findMany).not.toHaveBeenCalled();
    });

    it('returns null for orphaned logo UUID (file row missing) and logs a warning', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([
        { key: 'logo_light', value: 'orphan-id' },
      ]);
      mockPrisma.file.findMany.mockResolvedValue([]);

      const result = await service.getAll();
      expect(result.logo_light).toBeNull();
    });

    it('falls back to defaults when a setting row is missing', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([]);
      const result = await service.getAll();
      expect(result.company_name).toBe('My Company');
      expect(result.primary_color).toBe('#3B82F6');
      expect(result.timezone).toBe('UTC');
      expect(result.first_day_of_week).toBe('sunday');
      expect(result.date_format).toBe('YYYY-MM-DD');
    });
  });

  // ── bulkUpdate ───────────────────────────────────────────────────────────

  describe('bulkUpdate', () => {
    beforeEach(() => {
      mockPrisma.setting.findMany.mockResolvedValue([]);
      mockPrisma.$transaction.mockResolvedValue([]);
    });

    it('upserts each provided predefined non-logo key inside a transaction', async () => {
      await service.bulkUpdate({
        company_name: 'Acme',
        primary_color: '#FF0000',
      });
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrisma.setting.upsert).toHaveBeenCalledTimes(2);
      expect(mockPrisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: 'company_name' },
        update: { value: 'Acme' },
        create: { id: 'generated-id', key: 'company_name', value: 'Acme' },
      });
      expect(mockPrisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: 'primary_color' },
        update: { value: '#FF0000' },
        create: { id: 'generated-id', key: 'primary_color', value: '#FF0000' },
      });
    });

    it('silently filters out logo_light and logo_dark even if present in dto (defense-in-depth for Q7)', async () => {
      // Cast simulates a malformed call slipping past Zod's strip — verifies the
      // service still ignores keys outside UPDATABLE_KEYS.
      const dtoWithExtras = {
        company_name: 'Acme',
        logo_light: 'should-be-stripped',
        logo_dark: 'should-be-stripped',
      } as unknown as Parameters<typeof service.bulkUpdate>[0];

      await service.bulkUpdate(dtoWithExtras);
      const upsertCalls = mockPrisma.setting.upsert.mock.calls;
      const upsertedKeys = upsertCalls.map((args) => args[0].where.key);
      expect(upsertedKeys).toContain('company_name');
      expect(upsertedKeys).not.toContain('logo_light');
      expect(upsertedKeys).not.toContain('logo_dark');
    });

    it('skips the transaction entirely when dto contains no updatable keys', async () => {
      await service.bulkUpdate({});
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
      expect(mockPrisma.setting.upsert).not.toHaveBeenCalled();
    });

    it('returns the full settings object after the update', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([{ key: 'company_name', value: 'Acme' }]);
      const result = await service.bulkUpdate({ company_name: 'Acme' });
      expect(result.company_name).toBe('Acme');
    });
  });

  // ── uploadLogo ───────────────────────────────────────────────────────────

  describe('uploadLogo', () => {
    const file: Express.Multer.File = {
      buffer: Buffer.from('img'),
      mimetype: 'image/png',
      originalname: 'new.png',
    } as unknown as Express.Multer.File;

    it('rejects MIME types outside the allowlist with a BadRequestException', async () => {
      const badFile = { ...file, mimetype: 'application/zip' } as unknown as Express.Multer.File;
      await expect(service.uploadLogo('light', badFile)).rejects.toThrow(BadRequestException);
      expect(mockStorage.upload).not.toHaveBeenCalled();
    });

    it('uploads, upserts, and does NOT delete an old file when none was set', async () => {
      const newFile = sampleFile('file-new');
      mockStorage.upload.mockResolvedValue(newFile);
      mockPrisma.setting.findUnique.mockResolvedValue(null);
      mockPrisma.setting.upsert.mockResolvedValue({});
      mockStorage.toFileResource.mockReturnValue(sampleFileResource('file-new'));

      const result = await service.uploadLogo('light', file);

      expect(mockStorage.upload).toHaveBeenCalledWith(file.buffer, 'image/png', 'branding', 'new.png');
      expect(mockPrisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: 'logo_light' },
        update: { value: 'file-new' },
        create: { id: 'generated-id', key: 'logo_light', value: 'file-new' },
      });
      expect(mockStorage.delete).not.toHaveBeenCalled();
      expect(result).toEqual({ variant: 'light', file: sampleFileResource('file-new') });
    });

    it('replaces an existing logo by deleting the old file after the DB update succeeds', async () => {
      const newFile = sampleFile('file-new');
      mockStorage.upload.mockResolvedValue(newFile);
      mockPrisma.setting.findUnique.mockResolvedValue({ key: 'logo_dark', value: 'file-old' });
      mockPrisma.setting.upsert.mockResolvedValue({});
      mockStorage.delete.mockResolvedValue(undefined);
      mockStorage.toFileResource.mockReturnValue(sampleFileResource('file-new'));

      await service.uploadLogo('dark', file);

      expect(mockStorage.delete).toHaveBeenCalledWith('file-old');
    });

    it('cleans up the new file and re-throws if the DB upsert fails after upload succeeded', async () => {
      const newFile = sampleFile('file-new');
      mockStorage.upload.mockResolvedValue(newFile);
      mockPrisma.setting.findUnique.mockResolvedValue(null);
      mockPrisma.setting.upsert.mockRejectedValue(new Error('DB down'));
      mockStorage.delete.mockResolvedValue(undefined);

      await expect(service.uploadLogo('light', file)).rejects.toThrow('DB down');
      expect(mockStorage.delete).toHaveBeenCalledWith('file-new');
    });

    it('treats a failure deleting the OLD file as non-fatal — new logo stays live', async () => {
      const newFile = sampleFile('file-new');
      mockStorage.upload.mockResolvedValue(newFile);
      mockPrisma.setting.findUnique.mockResolvedValue({ key: 'logo_light', value: 'file-old' });
      mockPrisma.setting.upsert.mockResolvedValue({});
      mockStorage.delete.mockRejectedValue(new Error('S3 hiccup'));
      mockStorage.toFileResource.mockReturnValue(sampleFileResource('file-new'));

      // Should NOT throw — old-file cleanup failure is logged, not raised.
      await expect(service.uploadLogo('light', file)).resolves.toBeDefined();
    });
  });

  // ── deleteLogo ───────────────────────────────────────────────────────────

  describe('deleteLogo', () => {
    it('deletes the file from storage and nulls the setting on success', async () => {
      mockPrisma.setting.findUnique.mockResolvedValue({ key: 'logo_light', value: 'file-1' });
      mockStorage.delete.mockResolvedValue(undefined);
      mockPrisma.setting.update.mockResolvedValue({});

      await service.deleteLogo('light');

      expect(mockStorage.delete).toHaveBeenCalledWith('file-1');
      expect(mockPrisma.setting.update).toHaveBeenCalledWith({
        where: { key: 'logo_light' },
        data:  { value: null },
      });
    });

    it('throws NotFoundException when the setting value is null', async () => {
      mockPrisma.setting.findUnique.mockResolvedValue({ key: 'logo_light', value: null });
      await expect(service.deleteLogo('light')).rejects.toThrow(NotFoundException);
      expect(mockStorage.delete).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the setting row is missing entirely', async () => {
      mockPrisma.setting.findUnique.mockResolvedValue(null);
      await expect(service.deleteLogo('dark')).rejects.toThrow(NotFoundException);
    });

    it('does NOT null the setting if storage.delete throws', async () => {
      mockPrisma.setting.findUnique.mockResolvedValue({ key: 'logo_light', value: 'file-1' });
      mockStorage.delete.mockRejectedValue(new Error('S3 down'));

      await expect(service.deleteLogo('light')).rejects.toThrow('S3 down');
      expect(mockPrisma.setting.update).not.toHaveBeenCalled();
    });
  });

  // ── getPublic ────────────────────────────────────────────────────────────

  describe('getPublic', () => {
    it('returns branding fields plus jira_enabled flag', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([
        { key: 'company_name', value: 'Acme' },
        { key: 'logo_light', value: null },
        { key: 'logo_dark', value: null },
        { key: 'primary_color', value: '#FF0000' },
      ]);

      const result = await service.getPublic();

      expect(Object.keys(result).sort()).toEqual(
        ['company_name', 'jira_enabled', 'logo_dark_url', 'logo_light_url', 'primary_color'].sort(),
      );
    });

    it('queries branding keys and jira_api_token (not timezone/first_day_of_week/date_format)', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([]);
      await service.getPublic();
      expect(mockPrisma.setting.findMany).toHaveBeenCalledWith({
        where: { key: { in: ['company_name', 'logo_light', 'logo_dark', 'primary_color', 'jira_api_token'] } },
      });
    });

    it('returns null for logo URLs when no logo is set', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([
        { key: 'company_name', value: 'Acme' },
        { key: 'logo_light', value: null },
        { key: 'logo_dark', value: null },
        { key: 'primary_color', value: '#3B82F6' },
      ]);
      const result = await service.getPublic();
      expect(result.logo_light_url).toBeNull();
      expect(result.logo_dark_url).toBeNull();
    });

    it('returns URL strings for logos when set', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([
        { key: 'company_name', value: 'Acme' },
        { key: 'logo_light', value: 'file-1' },
        { key: 'logo_dark', value: null },
        { key: 'primary_color', value: '#3B82F6' },
      ]);
      mockPrisma.file.findMany.mockResolvedValue([sampleFile('file-1')]);
      mockStorage.getUrl.mockReturnValue('https://storage.example.com/file-1.png');

      const result = await service.getPublic();
      expect(result.logo_light_url).toBe('https://storage.example.com/file-1.png');
      expect(result.logo_dark_url).toBeNull();
    });

    it('returns null for orphaned logo UUID (file row missing)', async () => {
      mockPrisma.setting.findMany.mockResolvedValue([
        { key: 'logo_light', value: 'orphan' },
      ]);
      mockPrisma.file.findMany.mockResolvedValue([]);
      const result = await service.getPublic();
      expect(result.logo_light_url).toBeNull();
    });
  });

  // ── M17: Jira keys (encryption + masking + getJiraConfig) ───────────────

  describe('M17 Jira settings', () => {
    beforeAll(() => {
      __setEncryptionKeyForTests(randomBytes(32));
    });

    afterAll(() => {
      __resetEncryptionKeyForTests();
    });

    describe('getAll() — token masking', () => {
      it('returns "********" for jira_api_token when a row exists', async () => {
        mockPrisma.setting.findMany.mockResolvedValue([
          { key: 'jira_api_url', value: 'https://example.atlassian.net' },
          { key: 'jira_email', value: 'svc@example.com' },
          { key: 'jira_api_token', value: encrypt('actual-token') },
          { key: 'jira_project_key', value: 'HRM' },
        ]);
        mockPrisma.file.findMany.mockResolvedValue([]);

        const result = await service.getAll();

        expect(result.jira_api_url).toBe('https://example.atlassian.net');
        expect(result.jira_email).toBe('svc@example.com');
        expect(result.jira_api_token).toBe('********');
        expect(result.jira_project_key).toBe('HRM');
      });

      it('returns null for jira_api_token when no row exists', async () => {
        mockPrisma.setting.findMany.mockResolvedValue([]);
        mockPrisma.file.findMany.mockResolvedValue([]);

        const result = await service.getAll();

        expect(result.jira_api_token).toBeNull();
        expect(result.jira_api_url).toBeNull();
      });

      it('never exposes ciphertext on read', async () => {
        const ciphertext = encrypt('secret');
        mockPrisma.setting.findMany.mockResolvedValue([
          { key: 'jira_api_token', value: ciphertext },
        ]);
        mockPrisma.file.findMany.mockResolvedValue([]);

        const result = await service.getAll();
        const serialised = JSON.stringify(result);

        expect(serialised).not.toContain(ciphertext);
        expect(serialised).not.toContain('secret');
      });
    });

    describe('bulkUpdate() — token mask passthrough and encryption', () => {
      it('skips upsert when jira_api_token === "********" (no-op preserves stored token)', async () => {
        mockPrisma.$transaction.mockImplementation(async (queries: Promise<unknown>[]) =>
          Promise.all(queries),
        );
        mockPrisma.setting.findMany.mockResolvedValue([]);
        mockPrisma.file.findMany.mockResolvedValue([]);

        await service.bulkUpdate({
          jira_api_token: '********',
          jira_email: 'new@example.com',
        });

        // Only the email field should be in the upsert batch.
        const calls = (mockPrisma.setting.upsert as jest.Mock).mock.calls;
        const keys = calls.map((c) => c[0].where.key);
        expect(keys).not.toContain('jira_api_token');
        expect(keys).toContain('jira_email');
      });

      it('clears the token when jira_api_token === null', async () => {
        mockPrisma.$transaction.mockImplementation(async (queries: Promise<unknown>[]) =>
          Promise.all(queries),
        );
        mockPrisma.setting.findMany.mockResolvedValue([]);
        mockPrisma.file.findMany.mockResolvedValue([]);

        await service.bulkUpdate({ jira_api_token: null });

        const calls = (mockPrisma.setting.upsert as jest.Mock).mock.calls;
        const tokenCall = calls.find((c) => c[0].where.key === 'jira_api_token');
        expect(tokenCall).toBeDefined();
        expect(tokenCall[0].update.value).toBeNull();
      });

      it('encrypts the token when jira_api_token is a new plaintext string', async () => {
        mockPrisma.$transaction.mockImplementation(async (queries: Promise<unknown>[]) =>
          Promise.all(queries),
        );
        mockPrisma.setting.findMany.mockResolvedValue([]);
        mockPrisma.file.findMany.mockResolvedValue([]);

        const plaintext = 'ATATT3xFfGF0-NEW-TOKEN-VALUE';
        await service.bulkUpdate({ jira_api_token: plaintext });

        const calls = (mockPrisma.setting.upsert as jest.Mock).mock.calls;
        const tokenCall = calls.find((c) => c[0].where.key === 'jira_api_token');
        expect(tokenCall).toBeDefined();
        const stored = tokenCall[0].update.value as string;
        expect(stored).not.toBe(plaintext);
        expect(stored.split('.').length).toBe(3); // <iv>.<tag>.<ct>
        expect(decrypt(stored)).toBe(plaintext);
      });

      it('persists plaintext for non-encrypted Jira keys (url/email/projectKey)', async () => {
        mockPrisma.$transaction.mockImplementation(async (queries: Promise<unknown>[]) =>
          Promise.all(queries),
        );
        mockPrisma.setting.findMany.mockResolvedValue([]);
        mockPrisma.file.findMany.mockResolvedValue([]);

        await service.bulkUpdate({
          jira_api_url: 'https://co.atlassian.net',
          jira_project_key: 'HRM',
        });

        const calls = (mockPrisma.setting.upsert as jest.Mock).mock.calls;
        const urlCall = calls.find((c) => c[0].where.key === 'jira_api_url');
        const keyCall = calls.find((c) => c[0].where.key === 'jira_project_key');
        expect(urlCall[0].update.value).toBe('https://co.atlassian.net');
        expect(keyCall[0].update.value).toBe('HRM');
      });
    });

    describe('getJiraConfig()', () => {
      it('returns null when ANY of the four keys is missing', async () => {
        mockPrisma.setting.findMany.mockResolvedValue([
          { key: 'jira_api_url', value: 'https://co.atlassian.net' },
          { key: 'jira_email', value: 'svc@co.com' },
          // missing jira_api_token + jira_project_key
        ]);
        const result = await service.getJiraConfig();
        expect(result).toBeNull();
      });

      it('returns the decrypted plaintext config when all four are set', async () => {
        const plaintextToken = 'real-token-789';
        mockPrisma.setting.findMany.mockResolvedValue([
          { key: 'jira_api_url', value: 'https://co.atlassian.net' },
          { key: 'jira_email', value: 'svc@co.com' },
          { key: 'jira_api_token', value: encrypt(plaintextToken) },
          { key: 'jira_project_key', value: 'HRM' },
        ]);
        const result = await service.getJiraConfig();
        expect(result).toEqual({
          apiUrl: 'https://co.atlassian.net',
          email: 'svc@co.com',
          apiToken: plaintextToken,
          projectKey: 'HRM',
        });
      });

      it('returns null when the stored ciphertext fails to decrypt (corrupted)', async () => {
        mockPrisma.setting.findMany.mockResolvedValue([
          { key: 'jira_api_url', value: 'https://co.atlassian.net' },
          { key: 'jira_email', value: 'svc@co.com' },
          { key: 'jira_api_token', value: 'totally.bad.payload' },
          { key: 'jira_project_key', value: 'HRM' },
        ]);
        const result = await service.getJiraConfig();
        expect(result).toBeNull();
      });
    });
  });
});
