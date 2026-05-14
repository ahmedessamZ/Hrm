import { LateCalculatorService } from '../services/late-calculator.service';
import { TimeService } from '../../common/time/time.service';
import { ConfigService } from '@nestjs/config';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

describe('LateCalculatorService', () => {
  let service: LateCalculatorService;
  let time: TimeService;

  beforeEach(() => {
    const config = { get: jest.fn().mockReturnValue('UTC') } as unknown as ConfigService;
    time = new TimeService(config);
    service = new LateCalculatorService(time);
  });

  const plan = (startHm: string, grace: number) => ({
    startTime: startHm,
    gracePeriodMinutes: grace,
  });

  const at = (hm: string) => {
    const [h, m] = hm.split(':').map(Number);
    return dayjs.tz(`2026-04-20 ${hm}`, 'YYYY-MM-DD HH:mm', 'UTC').hour(h).minute(m).second(0);
  };

  it('exact match is not late', () => {
    expect(service.calculate(at('09:00'), plan('09:00', 0))).toBe(0);
  });

  it('within grace period is not late', () => {
    expect(service.calculate(at('09:15'), plan('09:00', 15))).toBe(0);
  });

  it('one minute past grace is 1 minute late', () => {
    expect(service.calculate(at('09:16'), plan('09:00', 15))).toBe(1);
  });

  it('rounds up partial-minute lateness', () => {
    // 09:15:30 → effectively 30 seconds past grace → ceil = 1
    const d = dayjs.tz('2026-04-20 09:15:30', 'YYYY-MM-DD HH:mm:ss', 'UTC');
    expect(service.calculate(d, plan('09:00', 15))).toBe(1);
  });

  it('overnight shift: 22:05 with plan 22:00 grace 10 is not late', () => {
    expect(service.calculate(at('22:05'), plan('22:00', 10))).toBe(0);
  });

  it('accepts Date-type startTime from Prisma', () => {
    const prismaTime = new Date(Date.UTC(1970, 0, 1, 9, 0));
    expect(service.calculate(at('09:10'), { startTime: prismaTime, gracePeriodMinutes: 15 })).toBe(
      0,
    );
  });
});
