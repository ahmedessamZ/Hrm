import { Injectable } from '@nestjs/common';
import type { VacationType } from '@prisma/client';
import type { VacationTypeResource } from '@hrm/types';

@Injectable()
export class VacationTypeSerializer {
  serialize(vt: VacationType): VacationTypeResource {
    return {
      id: vt.id,
      name: vt.name,
      balance: vt.balance,
      max_days_per_month: vt.maxDaysPerMonth,
      max_days_per_week: vt.maxDaysPerWeek,
      unlock_after_months: vt.unlockAfterMonths,
      notice_days: vt.noticeDays,
      is_paid: vt.isPaid,
      requires_manager_approval: vt.requiresManagerApproval,
      requires_hr_approval: vt.requiresHrApproval,
      is_active: vt.isActive,
      created_at: vt.createdAt.toISOString(),
      updated_at: vt.updatedAt.toISOString(),
    };
  }

  serializeMany(items: VacationType[]): VacationTypeResource[] {
    return items.map((i) => this.serialize(i));
  }
}
