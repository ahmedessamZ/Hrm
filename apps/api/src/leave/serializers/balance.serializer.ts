import { Injectable } from '@nestjs/common';
import type { BalanceResource } from '@hrm/types';

export interface BalanceData {
  vacationTypeId: string;
  vacationTypeName: string;
  year: number;
  total: number;
  used: number;
  pending: number;
  available: number;
  unlocked: boolean;
}

@Injectable()
export class BalanceSerializer {
  serialize(data: BalanceData): BalanceResource {
    return {
      vacation_type_id: data.vacationTypeId,
      vacation_type_name: data.vacationTypeName,
      year: data.year,
      total: data.total,
      used: data.used,
      pending: data.pending,
      available: data.available,
      unlocked: data.unlocked,
    };
  }

  serializeMany(items: BalanceData[]): BalanceResource[] {
    return items.map((i) => this.serialize(i));
  }
}
