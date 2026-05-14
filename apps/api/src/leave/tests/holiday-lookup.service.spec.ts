import { NoOpHolidayLookupService } from '../holiday-lookup.service';

describe('NoOpHolidayLookupService', () => {
  const service = new NoOpHolidayLookupService();

  it('returns an empty Set for any year', async () => {
    const result = await service.getHolidayDates(2026);
    expect(result).toBeInstanceOf(Set);
    expect(result.size).toBe(0);
  });

  it('returns an empty Set for a different year', async () => {
    const result = await service.getHolidayDates(2027);
    expect(result.size).toBe(0);
  });
});
