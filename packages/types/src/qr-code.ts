// M16 — QR Attendance response shapes

export interface QrGeneratorSummary {
  id: string;
  name: string;
}

export interface QrCodeResource {
  id: string;
  code: string;
  generated_by: QrGeneratorSummary;
  expires_at: string;      // ISO 8601 UTC
  is_active: boolean;
  is_expired: boolean;     // computed: expires_at < now(); not stored in DB
  deactivated_at: string | null;  // ISO 8601 UTC; null while still active
  created_at: string;      // ISO 8601 UTC
}
