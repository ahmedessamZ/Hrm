// M04 — Employee types and enums

export enum Gender {
  Male = 'male',
  Female = 'female',
}

export enum MaritalStatus {
  Single = 'single',
  Married = 'married',
  Divorced = 'divorced',
  Widowed = 'widowed',
}

export enum ContractType {
  Permanent = 'permanent',
  Fulltime = 'fulltime',
  Parttime = 'parttime',
  Freelance = 'freelance',
  CreditHours = 'credit_hours',
  Internship = 'internship',
}

export enum EmployeeLevel {
  Internship = 'internship',
  Entry = 'entry',
  Junior = 'junior',
  Mid = 'mid',
  Senior = 'senior',
  Lead = 'lead',
  Manager = 'manager',
}

export enum EmployeeStatus {
  Active = 'active',
  Inactive = 'inactive',
  Probation = 'probation',
  Suspended = 'suspended',
  Terminated = 'terminated',
}

export enum SocialInsuranceStatus {
  Enrolled = 'enrolled',
  NotEnrolled = 'not_enrolled',
  Pending = 'pending',
}

export interface EmployeeDepartment {
  id: string;
  name: string;
}

export interface EmployeePosition {
  id: string;
  name: string;
}

export interface EmployeeManager {
  id: string;
  name: string;
  employee_id: string;
}

export interface EmployeeResource {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  personal_email: string | null;
  phone: string;
  business_phone: string | null;
  date_of_birth: string | null;
  gender: Gender;
  marital_status: MaritalStatus | null;
  national_id: string | null;
  address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_relation: string | null;
  emergency_contact_phone: string | null;
  department: EmployeeDepartment;
  position: EmployeePosition;
  manager: EmployeeManager | null;
  level: EmployeeLevel;
  contract_type: ContractType;
  company_date_of_joining: string;
  status: EmployeeStatus;
  social_insurance_status: SocialInsuranceStatus | null;
  social_insurance_number: string | null;
  avatar: import('./file').FileResource | null;
  created_at: string;
  updated_at: string;
}

export interface EmployeeListResource {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  phone: string;
  department: EmployeeDepartment;
  position: EmployeePosition;
  level: EmployeeLevel;
  status: EmployeeStatus;
  avatar: Pick<import('./file').FileResource, 'id' | 'url'> | null;
  company_date_of_joining: string;
}
