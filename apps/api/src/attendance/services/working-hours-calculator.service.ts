import { Injectable } from '@nestjs/common';
import { Dayjs } from 'dayjs';
import { TimeService } from '../../common/time/time.service';

export interface WorkPlanHoursInput {
  startTime: Date | string;
  endTime: Date | string;
}

@Injectable()
export class WorkingHoursCalculatorService {
  constructor(private readonly time: TimeService) {}

  /**
   * Compute actual worked hours between checkIn and checkOut timestamps.
   * Rounded to 2 decimals. Correctly handles overnight shifts because
   * the inputs are full datetimes.
   */
  workingHours(checkIn: Dayjs, checkOut: Dayjs): number {
    const minutes = this.time.diffMinutes(checkOut, checkIn);
    const hours = minutes / 60;
    return this.round2(Math.max(0, hours));
  }

  /**
   * Expected hours in a single shift defined by the work plan.
   * If end_time < start_time, shift crosses midnight — add 24h.
   */
  expectedHours(plan: WorkPlanHoursInput): number {
    const startMin = this.toMinutesOfDay(plan.startTime);
    let endMin = this.toMinutesOfDay(plan.endTime);
    if (endMin <= startMin) {
      endMin += 24 * 60;
    }
    return this.round2((endMin - startMin) / 60);
  }

  /**
   * Missing hours = max(0, expected - actual), rounded to 2 decimals.
   * Off-day overtime (actual > expected) clamps to 0, not negative.
   */
  missingHours(expected: number, actual: number): number {
    return this.round2(Math.max(0, expected - actual));
  }

  private toMinutesOfDay(t: Date | string): number {
    if (typeof t === 'string') {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    }
    return t.getUTCHours() * 60 + t.getUTCMinutes();
  }

  private round2(n: number): number {
    return Math.round(n * 100) / 100;
  }
}
