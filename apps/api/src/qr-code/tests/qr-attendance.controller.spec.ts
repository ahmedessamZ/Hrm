import { QrAttendanceController } from '../qr-attendance.controller';

describe('QrAttendanceController', () => {
  let svc: { validateAndCheckIn: jest.Mock };
  let ctrl: QrAttendanceController;

  beforeEach(() => {
    svc = { validateAndCheckIn: jest.fn() };
    ctrl = new QrAttendanceController(svc as any);
  });

  it('is defined', () => {
    expect(ctrl).toBeDefined();
  });

  describe('checkIn', () => {
    it('delegates to service.validateAndCheckIn(dto.code, employeeId)', async () => {
      const code = 'a'.repeat(64);
      const dto = { code };
      const checkInResult = { attendance_id: 'att-1', checked_in_at: '2026-04-27T10:00:00Z' };
      svc.validateAndCheckIn.mockResolvedValue(checkInResult);

      const result = await ctrl.checkIn('emp-1', dto as any);

      expect(svc.validateAndCheckIn).toHaveBeenCalledWith(code, 'emp-1');
      expect(result).toEqual({ message: 'Check-in recorded', data: checkInResult });
    });
  });
});
