export interface BalanceResource {
  vacation_type_id: string;
  vacation_type_name: string;
  year: number;
  total: number;
  used: number;
  pending: number;
  available: number;
  unlocked: boolean;
}
