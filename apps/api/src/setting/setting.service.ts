import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import type {
  SettingsResource,
  PublicSettingsResource,
  LogoUploadResource,
  LogoVariant,
} from '@hrm/types';
import type { UpdateSettingsDto } from '@hrm/dto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { encrypt, decrypt } from '../common/utils/encryption.util';
import type { JiraConfig } from './setting.types';

// Storage collection for logos (Clarification Q5: 'branding' covers logos +
// any future branding assets like favicon, email header, login background).
const LOGO_COLLECTION = 'branding';

const ALLOWED_LOGO_MIMES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/svg+xml',
]);

const LOGO_KEY: Record<LogoVariant, 'logo_light' | 'logo_dark'> = {
  light: 'logo_light',
  dark: 'logo_dark',
};

// Default values match prisma/seed.ts seedSettings() and the Settings Keys
// table in the spec. Used as fallback if a setting row is missing for any
// reason (defense-in-depth — the seed normally populates every key).
const DEFAULTS = {
  company_name: 'My Company',
  primary_color: '#3B82F6',
  timezone: 'UTC',
  first_day_of_week: 'sunday',
  date_format: 'YYYY-MM-DD',
} as const;

// Predefined keys. PATCH bodies are filtered against this set as
// defense-in-depth (the DTO already strips unknown keys silently — see
// Clarification Q7). Logo keys are intentionally excluded — they cannot be
// set via PATCH (use the dedicated upload/delete endpoints).
const UPDATABLE_KEYS: ReadonlySet<keyof UpdateSettingsDto> = new Set([
  'company_name',
  'primary_color',
  'timezone',
  'first_day_of_week',
  'date_format',
  // M17 — Jira Integration keys.
  'jira_api_url',
  'jira_email',
  'jira_api_token',
  'jira_project_key',
]);

// M17 — Sentinel: GET /admin/settings returns this string for `jira_api_token`
// when a token is stored; PATCH treats an incoming value equal to this as a
// no-op for that field (preserves the existing stored ciphertext).
const TOKEN_MASK = '********';

@Injectable()
export class SettingService {
  private readonly logger = new Logger(SettingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async getAll(): Promise<SettingsResource> {
    const rows = await this.prisma.setting.findMany();
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const logoLightId = map.get('logo_light') ?? null;
    const logoDarkId = map.get('logo_dark') ?? null;

    const fileIds = [logoLightId, logoDarkId].filter(
      (id): id is string => id !== null && id !== '',
    );
    const files = fileIds.length
      ? await this.prisma.file.findMany({ where: { id: { in: fileIds } } })
      : [];
    const fileById = new Map(files.map((f) => [f.id, f]));

    const resolveLogo = (id: string | null) => {
      if (!id) return null;
      const file = fileById.get(id);
      if (!file) {
        this.logger.warn(`Setting references missing file ${id}`);
        return null;
      }
      return this.storage.toFileResource(file);
    };

    // M17 — `jira_api_token` is stored as ciphertext. The API never returns
    // the plaintext or the ciphertext; instead we expose a sentinel mask
    // when a value is stored so the admin UI can render "configured".
    const jiraApiTokenStored = map.get('jira_api_token') ?? null;
    const jiraTokenMasked: '********' | null =
      jiraApiTokenStored && jiraApiTokenStored !== '' ? TOKEN_MASK : null;

    return {
      company_name:      (map.get('company_name')      ?? DEFAULTS.company_name) as string,
      logo_light:        resolveLogo(logoLightId),
      logo_dark:         resolveLogo(logoDarkId),
      primary_color:     (map.get('primary_color')     ?? DEFAULTS.primary_color) as string,
      timezone:          (map.get('timezone')          ?? DEFAULTS.timezone) as string,
      first_day_of_week: ((map.get('first_day_of_week') ?? DEFAULTS.first_day_of_week) as SettingsResource['first_day_of_week']),
      date_format:       ((map.get('date_format')       ?? DEFAULTS.date_format) as SettingsResource['date_format']),
      // M17 — Jira keys (token always masked or null; never ciphertext).
      jira_api_url:      (map.get('jira_api_url')      ?? null) as string | null,
      jira_email:        (map.get('jira_email')        ?? null) as string | null,
      jira_api_token:    jiraTokenMasked,
      jira_project_key:  (map.get('jira_project_key')  ?? null) as string | null,
    };
  }

  async bulkUpdate(dto: UpdateSettingsDto): Promise<SettingsResource> {
    // Defense-in-depth: even though Zod strips unknown keys silently
    // (Clarification Q7), filter again at the service layer before
    // touching the DB. Logo keys are not in UPDATABLE_KEYS so they're
    // ignored even if a future schema change accidentally exposes them.
    type WriteOp = { key: string; value: string | null };
    const writes: WriteOp[] = [];

    for (const [key, value] of Object.entries(dto)) {
      if (!UPDATABLE_KEYS.has(key as keyof UpdateSettingsDto)) continue;
      if (value === undefined) continue;

      // M17 — `jira_api_token` mask passthrough (Business Rule 10):
      //   - "********" → no-op (preserve existing stored token)
      //   - null       → clear the stored token
      //   - any other  → encrypt and store
      if (key === 'jira_api_token') {
        if (value === TOKEN_MASK) continue; // no-op
        if (value === null) {
          writes.push({ key, value: null });
          continue;
        }
        if (typeof value !== 'string' || value.length === 0) continue;
        writes.push({ key, value: encrypt(value) });
        continue;
      }

      // M17 — other Jira keys can be cleared with `null`.
      if (value === null) {
        writes.push({ key, value: null });
        continue;
      }

      writes.push({ key, value: String(value) });
    }

    if (writes.length > 0) {
      await this.prisma.$transaction(
        writes.map(({ key, value }) =>
          this.prisma.setting.upsert({
            where:  { key },
            update: { value },
            create: { id: this.idGen.generate(), key, value },
          }),
        ),
      );
    }

    return this.getAll();
  }

  /**
   * M17 — Returns the decrypted Jira credentials when all four required
   * settings are present, or `null` otherwise (any missing/empty value
   * means "not configured" — callers should respond with 400). The
   * plaintext token never leaves this method's call chain except into
   * `JiraHttpClient` for the Authorization header.
   */
  async getJiraConfig(): Promise<JiraConfig | null> {
    const rows = await this.prisma.setting.findMany({
      where: {
        key: { in: ['jira_api_url', 'jira_email', 'jira_api_token', 'jira_project_key'] },
      },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const apiUrl = map.get('jira_api_url') ?? null;
    const email = map.get('jira_email') ?? null;
    const tokenCipher = map.get('jira_api_token') ?? null;
    const projectKey = map.get('jira_project_key') ?? null;

    if (!apiUrl || !email || !tokenCipher || !projectKey) {
      return null;
    }

    let apiToken: string;
    try {
      apiToken = decrypt(tokenCipher);
    } catch (err) {
      this.logger.error(`Failed to decrypt jira_api_token: ${String(err)}`);
      return null;
    }

    return { apiUrl, email, apiToken, projectKey };
  }

  async uploadLogo(
    variant: LogoVariant,
    file: Express.Multer.File,
  ): Promise<LogoUploadResource> {
    if (!ALLOWED_LOGO_MIMES.has(file.mimetype)) {
      throw new BadRequestException({
        messageKey: 'validation.failed',
        errors:  { file: [`MIME type ${file.mimetype} is not allowed. Allowed: jpeg, png, svg`] },
      });
    }

    const key = LOGO_KEY[variant];
    const newFile = await this.storage.upload(
      file.buffer,
      file.mimetype,
      LOGO_COLLECTION,
      file.originalname,
    );

    let oldFileId: string | null = null;
    try {
      const prior = await this.prisma.setting.findUnique({ where: { key } });
      oldFileId = prior?.value ?? null;

      await this.prisma.setting.upsert({
        where:  { key },
        update: { value: newFile.id },
        create: { id: this.idGen.generate(), key, value: newFile.id },
      });
    } catch (err) {
      // Step (1) succeeded but step (2) failed — clean up the newly
      // uploaded file so we don't leave an orphan, then re-raise.
      await this.storage.delete(newFile.id).catch((cleanupErr) => {
        this.logger.warn(
          `Failed to clean up new logo ${newFile.id} after DB error: ${String(cleanupErr)}`,
        );
      });
      throw err;
    }

    if (oldFileId) {
      // Step (3): best-effort delete of the prior logo. A failure here is
      // non-fatal — the new logo is already live and the old file is
      // recoverable as an orphan in storage.
      try {
        await this.storage.delete(oldFileId);
      } catch (cleanupErr) {
        this.logger.warn(
          `Failed to delete old logo ${oldFileId} after replacement: ${String(cleanupErr)}`,
        );
      }
    }

    return {
      variant,
      file: this.storage.toFileResource(newFile),
    };
  }

  async deleteLogo(variant: LogoVariant): Promise<void> {
    const key = LOGO_KEY[variant];
    const setting = await this.prisma.setting.findUnique({ where: { key } });

    if (!setting?.value) {
      throw new NotFoundException({
        message: 'Logo not found',
        errors:  { variant: ['No logo set'] },
      });
    }

    // Storage delete first; only null the setting if the file is gone.
    // If storage.delete throws, the setting still references a (possibly
    // gone) file id — the operator can retry.
    await this.storage.delete(setting.value);
    await this.prisma.setting.update({
      where: { key },
      data:  { value: null },
    });
  }

  async getPublic(): Promise<PublicSettingsResource> {
    const rows = await this.prisma.setting.findMany({
      where: { key: { in: ['company_name', 'logo_light', 'logo_dark', 'primary_color', 'jira_api_token'] } },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const logoLightId = map.get('logo_light') ?? null;
    const logoDarkId = map.get('logo_dark') ?? null;

    const fileIds = [logoLightId, logoDarkId].filter(
      (id): id is string => id !== null && id !== '',
    );
    const files = fileIds.length
      ? await this.prisma.file.findMany({ where: { id: { in: fileIds } } })
      : [];
    const fileById = new Map(files.map((f) => [f.id, f]));

    const urlOf = (id: string | null) => {
      if (!id) return null;
      const file = fileById.get(id);
      if (!file) {
        this.logger.warn(`Public settings: missing file ${id}`);
        return null;
      }
      return this.storage.getUrl(file);
    };

    const jiraToken = map.get('jira_api_token') ?? null;

    return {
      company_name:   (map.get('company_name')   ?? DEFAULTS.company_name) as string,
      logo_light_url: urlOf(logoLightId),
      logo_dark_url:  urlOf(logoDarkId),
      primary_color:  (map.get('primary_color')  ?? DEFAULTS.primary_color) as string,
      jira_enabled:   !!(jiraToken && jiraToken !== ''),
    };
  }
}
