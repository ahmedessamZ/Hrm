import { Injectable } from '@nestjs/common';

export abstract class HolidayLookupService {
  abstract getHolidayDates(year: number): Promise<Set<string>>;
}

@Injectable()
export class NoOpHolidayLookupService extends HolidayLookupService {
  async getHolidayDates(_year: number): Promise<Set<string>> {
    return new Set<string>();
  }
}
