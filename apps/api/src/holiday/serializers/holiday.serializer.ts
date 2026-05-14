import { Injectable } from '@nestjs/common';
import type { Department, Holiday } from '@prisma/client';
import type { HolidayDepartmentRef, HolidayResource } from '@hrm/types';

@Injectable()
export class HolidaySerializer {
  /**
   * Serialize a Holiday row with the relevant hydrated Department objects.
   * If `holiday.departments` is null → response `departments` is null.
   * Otherwise → mapped array of `{ id, name }` hydrated from `deptMap` (any UUID
   * not found in the map is silently skipped — can happen if a department was
   * deleted after the holiday row was written).
   */
  serialize(holiday: Holiday, deptMap: Map<string, Department>): HolidayResource {
    return {
      id: holiday.id,
      name: holiday.name,
      date: this.formatDate(holiday.date),
      end_date: holiday.endDate ? this.formatDate(holiday.endDate) : null,
      description: holiday.description,
      type: holiday.type,
      is_recurring: holiday.isRecurring,
      is_paid: holiday.isPaid,
      departments: this.hydrateDepartments(holiday.departments, deptMap),
      color: holiday.color ?? '#3B82F6',
      is_active: holiday.isActive,
      created_at: holiday.createdAt.toISOString(),
      updated_at: holiday.updatedAt.toISOString(),
    };
  }

  serializeMany(
    holidays: Holiday[],
    deptMap: Map<string, Department>,
  ): HolidayResource[] {
    return holidays.map((h) => this.serialize(h, deptMap));
  }

  /**
   * Collect the union of all department UUIDs referenced across a page of
   * holidays. Used by the service to batch the hydration query.
   */
  collectDepartmentIds(holidays: Holiday[]): string[] {
    const ids = new Set<string>();
    for (const h of holidays) {
      const arr = h.departments as string[] | null;
      if (Array.isArray(arr)) {
        for (const id of arr) ids.add(id);
      }
    }
    return Array.from(ids);
  }

  private hydrateDepartments(
    raw: unknown,
    deptMap: Map<string, Department>,
  ): HolidayDepartmentRef[] | null {
    if (raw === null || raw === undefined) return null;
    if (!Array.isArray(raw)) return null;
    const hydrated: HolidayDepartmentRef[] = [];
    for (const id of raw as string[]) {
      const dept = deptMap.get(id);
      if (dept) hydrated.push({ id: dept.id, name: dept.name });
    }
    return hydrated;
  }

  private formatDate(d: Date): string {
    // DATE columns — format as YYYY-MM-DD in UTC.
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
