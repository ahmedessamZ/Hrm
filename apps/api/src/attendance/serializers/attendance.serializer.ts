import type { Attendance, File } from '@prisma/client';
import type { AttendanceResource } from '@hrm/types';
import { TimeService } from '../../common/time/time.service';
import { StorageService } from '../../storage/storage.service';
import dayjs from 'dayjs';

export type AttendanceWithRefs = Attendance & {
  employee: {
    id: string;
    name: string;
    employeeId: string;
    avatar: File | null;
    department: { id: string; name: string } | null;
  };
};

export function toAttendanceResource(
  row: AttendanceWithRefs,
  time: TimeService,
  storage: StorageService,
): AttendanceResource {
  return {
    id: row.id,
    employee: {
      id: row.employee.id,
      name: row.employee.name,
      employee_id: row.employee.employeeId,
      avatar_url: row.employee.avatar ? storage.getUrl(row.employee.avatar) : null,
      department: row.employee.department,
    },
    date: time.formatIsoDate(dayjs(row.date)),
    check_in_time: row.checkInTime ? row.checkInTime.toISOString() : null,
    check_out_time: row.checkOutTime ? row.checkOutTime.toISOString() : null,
    working_hours: row.workingHours !== null ? Number(row.workingHours) : null,
    missing_hours: row.missingHours !== null ? Number(row.missingHours) : null,
    late_minutes: row.lateMinutes,
    is_late: row.lateMinutes > 0,
    is_manual: row.isManual,
    notes: row.notes,
    created_at: row.createdAt.toISOString(),
  };
}
