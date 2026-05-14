import type { Attendance } from '@prisma/client';
import type { AttendanceDurationResponse } from '@hrm/types';
import { TimeService } from '../../common/time/time.service';
import dayjs from 'dayjs';

export function toAttendanceDurationResponse(
  row: Attendance | null,
  time: TimeService,
): AttendanceDurationResponse {
  if (!row || !row.checkInTime || row.checkOutTime !== null) {
    return {
      is_checked_in: false,
      check_in_time: null,
      duration_minutes: 0,
      formatted: '0h 0m',
    };
  }

  const minutes = Math.max(0, time.diffMinutes(time.now(), dayjs(row.checkInTime)));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;

  return {
    is_checked_in: true,
    check_in_time: time.formatHms(dayjs(row.checkInTime)),
    duration_minutes: minutes,
    formatted: `${h}h ${m}m`,
  };
}
