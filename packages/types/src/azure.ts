// M033 — Azure AD Integration shared types

export type AzureOperation =
  | 'provision_user'
  | 'assign_licenses'
  | 'remove_licenses'
  | 'update_manager'
  | 'remove_manager'
  | 'deactivate_user'
  | 'configure_forwarding'
  | 'reassign_direct_reports'
  | 'update_settings'
  | 'test_connection'
  | 'sso_login_success'
  | 'sso_login_failed_unmatched';

export interface AzureSettingsResponse {
  tenant_id: string | null;
  client_id: string | null;
  client_secret: '********' | null;
  redirect_uri: string | null;
  sso_enabled_at: string | null;
  grace_period_days: number;
  connection_status: 'connected' | 'disconnected' | 'error' | null;
}

export interface AzureLicenseSkuResponse {
  sku_id: string;
  sku_part_number: string;
  display_name: string;
  prepaid_enabled: number;
  consumed: number;
  remaining: number;
}

export interface SharedMailboxResponse {
  id: string;
  display_name: string;
  primary_smtp_address: string;
}

export interface AzureDirectReportResponse {
  azure_object_id: string;
  upn: string;
  display_name: string;
}

export interface AzureUserPickerResponse {
  azure_object_id: string;
  upn: string;
  display_name: string;
  account_enabled: boolean;
}

export interface AzureUserMappingListItem {
  id: string;
  azure_object_id: string;
  azure_upn: string;
  display_name: string | null;
  account_enabled: boolean | null;
  license_count: number;
  employee: {
    id: string;
    name: string;
    department: string | null;
    position: string | null;
    status: string;
  } | null;
  last_synced_at: string | null;
}

export interface AzureUserMappingResponse extends AzureUserMappingListItem {
  manager_id: string | null;
  manager_upn: string | null;
  licenses: Array<{
    sku_id: string;
    sku_part_number: string;
    display_name: string;
  }>;
}

export interface DeactivationStepResult {
  name: string;
  status: 'success' | 'skipped' | 'failed';
  error: string | null;
}

export interface DeactivationResponse {
  steps: DeactivationStepResult[];
  audit_log_id: string;
}

export interface LicenseUpdateResponse {
  added: string[];
  removed: string[];
  failed: Array<{ sku_id: string; reason: string }>;
}

export interface ManagerUpdateResponse {
  updated: boolean;
  new_manager_upn: string | null;
}

export interface AzureAuditLogResponse {
  id: string;
  actor_admin: { id: string; name: string };
  target_upn: string;
  operation: AzureOperation;
  details: Record<string, unknown> | null;
  graph_request_id: string | null;
  created_at: string;
}

export interface ProvisioningStepResult {
  name: string;
  status: 'success' | 'skipped' | 'failed';
  error: string | null;
}

export interface AzureProvisioningResponse {
  azure_user: {
    object_id: string;
    upn: string;
    temp_password: string | null;
    invite_sent: boolean;
  };
  provisioning_steps: ProvisioningStepResult[];
}

export interface TestConnectionResponse {
  connected: boolean;
  tenant_name: string;
  tested_at: string;
}
