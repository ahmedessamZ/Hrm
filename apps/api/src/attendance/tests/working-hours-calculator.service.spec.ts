import { WorkingHoursCalculatorService } from '../services/working-hours-calculator.service';
import { TimeService } from '../../common/time/time.service';
import { ConfigService } from '@nestjs/config';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

describe('WorkingHoursCalculatorService', () => {
  let service: WorkingHoursCalculatorService;

  beforeEach(() => {
    const config = { get: jest.fn().mockReturnValue('UTC') } as unknown as ConfigService;
    const time = new TimeService(config);
    service = new WorkingHoursCalculatorService(time);
  });

  const at = (isoLike: string) => dayjs.tz(isoLike, 'YYYY-MM-DD HH:mm', 'UTC');

  describe('workingHours', () => {
    it('same-day 09:00 → 17:00 = 8.00', () => {
      expect(service.workingHours(at('2026-04-20 09:00'), at('2026-04-20 17:00'))).toBe(8);
    });

    it('overnight 22:15 → 06:10 next day = 7.92', () => {
      expect(service.workingHours(at('2026-04-20 22:15'), at('2026-04-21 06:10'))).toBe(7.92);
    });

    it('crosses-midnight 23:59 → 00:01 = 0.03', () => {
      expect(service.workingHours(at('2026-04-20 23:59'), at('2026-04-21 00:01'))).toBe(0.03);
    });

    it('clamps negatives to 0 (defensive)', () => {
      expect(service.workingHours(at('2026-04-20 17:00'), at('2026-04-20 09:00'))).toBe(0);
    });
  });

  describe('expectedHours', () => {
    it('09:00–17:00 plan = 8h', () => {
      expect(service.expectedHours({ startTime: '09:00', endTime: '17:00' })).toBe(8);
    });

    it('overnight 22:00–06:00 plan = 8h (adds 24h)', () => {
      expect(service.expectedHours({ startTime: '22:00', endTime: '06:00' })).toBe(8);
    });

    it('accepts Prisma Date types', () => {
      const start = new Date(Date.UTC(1970, 0, 1, 9, 30));
      const end = new Date(Date.UTC(1970, 0, 1, 17, 30));
      expect(service.expectedHours({ startTime: start, endTime: end })).toBe(8);
    });
  });

  describe('missingHours', () => {
    it('expected > actual returns positive diff', () => {
      expect(service.missingHours(8, 6.5)).toBe(1.5);
    });

    it('expected < actual (overtime) clamps to 0', () => {
      expect(service.missingHours(8, 9.5)).toBe(0);
    });

    it('equal → 0', () => {
      expect(service.missingHours(8, 8)).toBe(0);
    });
  });
});
