import { Injectable } from '@nestjs/common';
import { HolidayLookupService } from '../leave/holiday-lookup.service';
import { HolidayService } from './holiday.service';
import { utcIsoDate } from '../common/time/utc-date';

/**
 * Concrete implementation of M07's `HolidayLookupService` contract, backed by
 * M08's `HolidayService`. Replaces `NoOpHolidayLookupService` in the
 * `LeaveModule` provider bindings.
 *
 * Per research.md Decision 9, the M07 interface is department-unaware
 * (year-only input), so this adapter intentionally passes `undefined` for the
 * `departmentId` argument — meaning M07's balance calculation excludes BOTH
 * company-wide and every department-scoped holiday. This is the safest
 * approximation without breaking the M07 contract.
 */
@Injectable()
export class PrismaHolidayLookupService extends HolidayLookupService {
  constructor(private readonly holidayService: HolidayService) {
    super();
  }

  async getHolidayDates(year: number): Promise<Set<string>> {
    const start = new Date(Date.UTC(year, 0, 1));
    const end = new Date(Date.UTC(year, 11, 31));
    const dates = await this.holidayService.getHolidayDatesForRange(start, end);
    return new Set(dates.map((d) => utcIsoDate(d)));
  }
}
