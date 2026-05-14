import { Injectable } from '@nestjs/common';
import type { AttendanceType } from '@prisma/client';
import type { AttendanceTypeResource } from '@hrm/types';

@Injectable()
export class AttendanceTypeSerializer {
  serialize(at: AttendanceType): AttendanceTypeResource {
    return {
      id: at.id,
      name: at.name,
      description: at.description,
      has_limit: at.hasLimit,
      max_hours_per_month: at.maxHoursPerMonth,
      max_requests_per_month: at.maxRequestsPerMonth,
      max_hours_per_request: at.maxHoursPerRequest ? Number(at.maxHoursPerRequest) : null,
      requires_approval: at.requiresApproval,
      is_active: at.isActive,
      created_at: at.createdAt.toISOString(),
      updated_at: at.updatedAt.toISOString(),
    };
  }

  serializeMany(items: AttendanceType[]): AttendanceTypeResource[] {
    return items.map((i) => this.serialize(i));
  }
}
