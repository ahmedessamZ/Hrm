import { z } from 'zod';

export const UploadLogoVariantSchema = z.enum(['light', 'dark']);

export type UploadLogoVariant = z.infer<typeof UploadLogoVariantSchema>;
