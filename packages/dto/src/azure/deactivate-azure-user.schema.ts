import { z } from 'zod';

export const DeactivateAzureUserSchema = z
  .object({
    removeLicenses: z.boolean().default(false),
    reassignDirectReports: z.boolean().default(false),
    replacementManagerAzureObjectId: z.string().nullable().optional(),
    forwardEmail: z.boolean().default(false),
    forwardingMailboxAddresses: z.array(z.string().email()).default([]),
  })
  .refine(
    (d) => !d.reassignDirectReports || !!d.replacementManagerAzureObjectId,
    { message: 'i18n:azure.replacement_manager_required', path: ['replacementManagerAzureObjectId'] },
  )
  .refine(
    (d) => !d.forwardEmail || d.forwardingMailboxAddresses.length > 0,
    { message: 'i18n:azure.forwarding_mailbox_required', path: ['forwardingMailboxAddresses'] },
  );

export type DeactivateAzureUserDto = z.infer<typeof DeactivateAzureUserSchema>;
