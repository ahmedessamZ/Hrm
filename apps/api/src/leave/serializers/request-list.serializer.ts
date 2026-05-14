import { Injectable } from '@nestjs/common';
import type { Request, File } from '@prisma/client';
import type { RequestListItem } from '@hrm/types';
import { StorageService } from '../../storage/storage.service';

type RequestWithEmployee = Request & {
  employee?: { id: string; name: string; avatar: File | null } | null;
};

@Injectable()
export class RequestListSerializer {
  constructor(private readonly storage: StorageService) {}

  serialize(request: RequestWithEmployee): RequestListItem {
    return {
      id: request.id,
      employee_id: request.employeeId,
      employee: request.employee
        ? {
            id: request.employee.id,
            name: request.employee.name,
            avatar_url: request.employee.avatar
              ? this.storage.getUrl(request.employee.avatar)
              : null,
          }
        : null,
      type: request.type as RequestListItem['type'],
      vacation_type_id: request.vacationTypeId,
      attendance_type_id: request.attendanceTypeId,
      status: request.status as RequestListItem['status'],
      current_stage: request.currentStage as RequestListItem['current_stage'],
      reason: request.reason,
      start_date: request.startDate ? request.startDate.toISOString().split('T')[0] : null,
      end_date: request.endDate ? request.endDate.toISOString().split('T')[0] : null,
      request_date: request.requestDate
        ? request.requestDate.toISOString().split('T')[0]
        : null,
      total_days: request.totalDays ? Number(request.totalDays) : null,
      hours: request.hours ? Number(request.hours) : null,
      reviewed_by: request.reviewedBy,
      escalated_to: request.escalatedTo,
      created_at: request.createdAt.toISOString(),
    };
  }

  serializeMany(items: RequestWithEmployee[]): RequestListItem[] {
    return items.map((i) => this.serialize(i));
  }
}
