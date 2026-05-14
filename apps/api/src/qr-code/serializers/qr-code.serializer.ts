import { QrCodeResource } from '@hrm/types';

export function serializeQrCode(
  qrCode: {
    id: string;
    code: string;
    generatedBy: string;
    expiresAt: Date;
    isActive: boolean;
    deactivatedAt: Date | null;
    createdAt: Date;
    generator: { id: string; name: string };
  },
): QrCodeResource {
  return {
    id: qrCode.id,
    code: qrCode.code,
    generated_by: {
      id: qrCode.generator.id,
      name: qrCode.generator.name,
    },
    expires_at: qrCode.expiresAt.toISOString(),
    is_active: qrCode.isActive,
    is_expired: qrCode.expiresAt < new Date(),
    deactivated_at: qrCode.deactivatedAt?.toISOString() ?? null,
    created_at: qrCode.createdAt.toISOString(),
  };
}
