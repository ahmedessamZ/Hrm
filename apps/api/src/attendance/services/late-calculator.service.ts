import { Injectable } from '@nestjs/common';
import { Dayjs } from 'dayjs';
import { TimeService } from '../../common/time/time.service';

export interface WorkPlanLateInput {
  startTime: Date | string; // Prisma returns Date for TIME columns
  gracePeriodMinutes: number;
}

@Injectable()
export class LateCalculatorService {
  constructor(private readonly time: TimeService) {}

  /**
   * Compute late minutes for a check-in against a work plan.
   * Returns 0 if check-in is at or before start_time + grace_period_minutes.
   * Otherwise returns ceiling minutes past the grace deadline.
   *
   * The work plan start_time is a recurring wall-clock time; we project it
   * onto the same calendar day as the check-in (in deployment TZ).
   */
  calculate(checkInDt: Dayjs, plan: WorkPlanLateInput): number {
    const hm = this.extractHm(plan.startTime);
    const startToday = this.time.parseHmOn(hm, checkInDt);
    const graceDeadline = startToday.add(plan.gracePeriodMinutes ?? 0, 'minute');

    // Use second precision so partial-minute lateness rounds up to a full minute.
    const diffSeconds = checkInDt.diff(graceDeadline, 'second');
    if (diffSeconds <= 0) return 0;
    return Math.ceil(diffSeconds / 60);
  }

  private extractHm(t: Date | string): string {
    if (typeof t === 'string') {
      // Might be 'HH:mm' or 'HH:mm:ss'
      return t.slice(0, 5);
    }
    // Prisma returns a Date with a fixed epoch date but correct UTC hh:mm
    const h = String(t.getUTCHours()).padStart(2, '0');
    const m = String(t.getUTCMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
}
