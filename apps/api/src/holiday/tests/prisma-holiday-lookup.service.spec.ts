import { PrismaHolidayLookupService } from '../prisma-holiday-lookup.service';
import type { HolidayService } from '../holiday.service';

describe('PrismaHolidayLookupService', () => {
  const makeMockHolidayService = () =>
    ({
      getHolidayDatesForRange: jest.fn(),
    }) as unknown as jest.Mocked<HolidayService>;

  it('returns an empty Set when HolidayService returns no dates', async () => {
    const holidayService = makeMockHolidayService();
    (holidayService.getHolidayDatesForRange as jest.Mock).mockResolvedValue([]);

    const adapter = new PrismaHolidayLookupService(holidayService);
    const result = await adapter.getHolidayDates(2025);

    expect(result).toBeInstanceOf(Set);
    expect(result.size).toBe(0);
  });

  it('maps Date[] → Set<string> with YYYY-MM-DD formatting', async () => {
    const holidayService = makeMockHolidayService();
    (holidayService.getHolidayDatesForRange as jest.Mock).mockResolvedValue([
      new Date('2025-01-01T00:00:00.000Z'),
      new Date('2025-03-30T00:00:00.000Z'),
      new Date('2025-12-31T00:00:00.000Z'),
    ]);

    const adapter = new PrismaHolidayLookupService(holidayService);
    const result = await adapter.getHolidayDates(2025);

    expect(Array.from(result).sort()).toEqual([
      '2025-01-01',
      '2025-03-30',
      '2025-12-31',
    ]);
  });

  it('preserves multi-day expansion from the underlying service', async () => {
    const holidayService = makeMockHolidayService();
    (holidayService.getHolidayDatesForRange as jest.Mock).mockResolvedValue([
      new Date('2025-03-30T00:00:00.000Z'),
      new Date('2025-03-31T00:00:00.000Z'),
      new Date('2025-04-01T00:00:00.000Z'),
    ]);

    const adapter = new PrismaHolidayLookupService(holidayService);
    const result = await adapter.getHolidayDates(2025);

    expect(result.size).toBe(3);
    expect(result.has('2025-03-30')).toBe(true);
    expect(result.has('2025-03-31')).toBe(true);
    expect(result.has('2025-04-01')).toBe(true);
  });

  it('queries the full calendar year (Jan 1 → Dec 31) in UTC', async () => {
    const holidayService = makeMockHolidayService();
    (holidayService.getHolidayDatesForRange as jest.Mock).mockResolvedValue([]);

    const adapter = new PrismaHolidayLookupService(holidayService);
    await adapter.getHolidayDates(2025);

    expect(holidayService.getHolidayDatesForRange).toHaveBeenCalledWith(
      new Date('2025-01-01T00:00:00.000Z'),
      new Date('2025-12-31T00:00:00.000Z'),
    );
  });

  it('does NOT forward a departmentId (per research.md Decision 9)', async () => {
    const holidayService = makeMockHolidayService();
    (holidayService.getHolidayDatesForRange as jest.Mock).mockResolvedValue([]);

    const adapter = new PrismaHolidayLookupService(holidayService);
    await adapter.getHolidayDates(2025);

    const call = (holidayService.getHolidayDatesForRange as jest.Mock).mock.calls[0];
    expect(call).toHaveLength(2);
  });

  it('formats dates uniformly even when source Date has non-midnight time', async () => {
    const holidayService = makeMockHolidayService();
    (holidayService.getHolidayDatesForRange as jest.Mock).mockResolvedValue([
      new Date('2025-06-15T14:30:45.123Z'),
    ]);

    const adapter = new PrismaHolidayLookupService(holidayService);
    const result = await adapter.getHolidayDates(2025);
    expect(Array.from(result)).toEqual(['2025-06-15']);
  });
});
