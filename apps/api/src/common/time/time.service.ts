import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import dayjs, { Dayjs } from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

@Injectable()
export class TimeService {
  private readonly tz: string;

  constructor(private readonly config: ConfigService) {
    this.tz = this.config.get<string>('TZ') ?? 'UTC';
  }

  get zone(): string {
    return this.tz;
  }

  now(): Dayjs {
    return dayjs().tz(this.tz);
  }

  today(): Dayjs {
    return this.now().startOf('day');
  }

  parseHmOn(hm: string, onDate: Dayjs): Dayjs {
    const [h, m] = hm.split(':').map(Number);
    return onDate.tz(this.tz).startOf('day').hour(h).minute(m).second(0).millisecond(0);
  }

  diffMinutes(a: Dayjs, b: Dayjs): number {
    return a.diff(b, 'minute');
  }

  formatHms(d: Dayjs): string {
    return d.tz(this.tz).format('HH:mm:ss');
  }

  formatIsoDate(d: Dayjs): string {
    return d.tz(this.tz).format('YYYY-MM-DD');
  }

  monthRange(yyyymm: string): { start: Dayjs; end: Dayjs } {
    const start = dayjs.tz(`${yyyymm}-01`, 'YYYY-MM-DD', this.tz).startOf('day');
    const end = start.endOf('month');
    return { start, end };
  }

  weekdayName(d: Dayjs): string {
    const idx = d.tz(this.tz).day();
    return WEEKDAYS[idx];
  }

  isWorkingDay(d: Dayjs, workingDays: string[]): boolean {
    return workingDays.includes(this.weekdayName(d));
  }

  toJsDate(d: Dayjs): Date {
    return d.toDate();
  }
}
