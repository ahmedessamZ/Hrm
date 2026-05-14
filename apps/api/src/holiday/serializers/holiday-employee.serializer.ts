import { Injectable } from '@nestjs/common';
import type { Holiday } from '@prisma/client';
import type { HolidayEmployeeItem } from '@hrm/types';

@Injectable()
export class HolidayEmployeeSerializer {
  /**
   * Serialize a Holiday for the employee portal view using pre-resolved dates.
   * `resolvedDate` and `resolvedEndDate` are the materialized dates (Feb 29 →
   * Feb 28 substitution already applied for recurring holidays targeting a
   * non-leap year).
   */
  serialize(
    holiday: Holiday,
    resolvedDate: Date,
    resolvedEndDate: Date | null,
  ): HolidayEmployeeItem {
    return {
      id: holiday.id,
      name: holiday.name,
      date: this.formatDate(resolvedDate),
      end_date: resolvedEndDate ? this.formatDate(resolvedEndDate) : null,
      description: holiday.description,
      type: holiday.type,
      is_recurring: holiday.isRecurring,
      color: holiday.color ?? '#3B82F6',
    };
  }

  private formatDate(d: Date): string {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
