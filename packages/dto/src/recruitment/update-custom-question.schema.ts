import { z } from 'zod';

const optionRequiringTypes = ['select', 'checkbox'] as const;

export const UpdateCustomQuestionSchema = z
  .object({
    question_text: z.string().min(1).max(500).optional(),
    question_type: z
      .enum(['text', 'textarea', 'select', 'checkbox', 'date', 'file_upload', 'toggle'])
      .optional(),
    options: z.array(z.string()).optional(),
    is_required: z.boolean().optional(),
    is_active: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.question_type &&
      optionRequiringTypes.includes(data.question_type as (typeof optionRequiringTypes)[number])
    ) {
      if (!data.options || data.options.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options'],
          message: 'At least 2 options are required for select and checkbox question types',
        });
      }
    }
  });

export type UpdateCustomQuestionDto = z.infer<typeof UpdateCustomQuestionSchema>;
