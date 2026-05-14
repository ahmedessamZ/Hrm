// M14 — Settings & Branding resource types

import type { FileResource } from './file';

export interface SettingsResource {
  company_name: string;
  logo_light: FileResource | null;
  logo_dark: FileResource | null;
  primary_color: string;
  timezone: string;
  first_day_of_week: 'sunday' | 'monday' | 'saturday';
  date_format: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'DD-MM-YYYY';

  // M17 — Jira Integration settings.
  // `jira_api_token` is returned as the literal string `'********'` when a
  // token is stored, or `null` when unset. The encrypted ciphertext is
  // never returned through any API.
  jira_api_url: string | null;
  jira_email: string | null;
  jira_api_token: '********' | null;
  jira_project_key: string | null;
}

export interface PublicSettingsResource {
  company_name: string;
  logo_light_url: string | null;
  logo_dark_url: string | null;
  primary_color: string;
  jira_enabled: boolean;
}

export type LogoVariant = 'light' | 'dark';

export interface LogoUploadResource {
  variant: LogoVariant;
  file: FileResource;
}
