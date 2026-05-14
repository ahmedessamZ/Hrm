import type { PrismaClient } from '@prisma/client';

export async function seedSettings(prisma: PrismaClient, newId: () => string): Promise<void> {
  const defaults: { key: string; value: string | null }[] = [
    { key: 'company_name',      value: 'My Company' },
    { key: 'logo_light',        value: null },
    { key: 'logo_dark',         value: null },
    { key: 'primary_color',     value: '#3B82F6' },
    { key: 'timezone',          value: 'UTC' },
    { key: 'first_day_of_week', value: 'sunday' },
    { key: 'date_format',       value: 'YYYY-MM-DD' },
  ];

  for (const { key, value } of defaults) {
    await prisma.setting.upsert({
      where:  { key },
      update: {},
      create: { id: newId(), key, value },
    });
  }
  console.log(`Settings seeded — ${defaults.length} upserted`);
}
