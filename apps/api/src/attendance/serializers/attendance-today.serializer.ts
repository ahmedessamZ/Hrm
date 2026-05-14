import type { Attendance } from '@prisma/client';
import type { AttendanceTodayResponse } from '@hrm/types';
import { TimeService } from '../../common/time/time.service';
import dayjs from 'dayjs';

export function toAttendanceTodayResponse(
  row: Attendance | null,
  time: TimeService,
): AttendanceTodayResponse {
  if (!row || !row.checkInTime) {
    return {
      is_checked_in: false,
      check_in_time: null,
      check_out_time: null,
      late_minutes: 0,
      is_late: false,
      working_hours: null,
      missing_hours: null,
    };
  }

  return {
    is_checked_in: row.checkOutTime === null,
    check_in_time: time.formatHms(dayjs(row.checkInTime)),
    check_out_time: row.checkOutTime ? time.formatHms(dayjs(row.checkOutTime)) : null,
    late_minutes: row.lateMinutes,
    is_late: row.lateMinutes > 0,
    working_hours: row.workingHours ? Number(row.workingHours) : null,
    missing_hours: row.missingHours ? Number(row.missingHours) : null,
  };
}
