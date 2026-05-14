export const SEEDS = {
  admin: {
    id: 'aaaaaaaa-0000-0000-0000-000000000001',
    email: 'admin@test.hrm',
    password: 'TestAdmin@123',
  },
  employee: {
    id: 'eeeeeeee-0000-0000-0000-000000000001',
    email: 'employee@test.hrm',
    password: 'TestEmp@123',
  },
  department: {
    id: 'dddddddd-0000-0000-0000-000000000001',
    name: 'Engineering',
  },
  position: {
    id: 'bbbbbbbb-0000-0000-0000-000000000001',
    title: 'Software Engineer',
  },
  asset: {
    id: 'aaaaaaaa-1111-0000-0000-000000000001',
    serial_number: 'SN-TEST-0001',
  },
  workPlan: {
    id: 'cccccccc-0000-0000-0000-000000000001',
    name: 'Default Work Plan',
  },
} as const;
