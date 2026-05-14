export type HolidayType = 'public' | 'religious' | 'national' | 'company';

export interface HolidayDepartmentRef {
  id: string;
  name: string;
}

export interface HolidayResource {
  id: string;
  name: string;
  date: string;
  end_date: string | null;
  description: string | null;
  type: HolidayType;
  is_recurring: boolean;
  is_paid: boolean;
  departments: HolidayDepartmentRef[] | null;
  color: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type HolidayListItem = HolidayResource;

export interface HolidayEmployeeItem {
  id: string;
  name: string;
  date: string;
  end_date: string | null;
  description: string | null;
  type: HolidayType;
  is_recurring: boolean;
  color: string;
}
