import { Test, TestingModule } from '@nestjs/testing';
import { EmployeeDashboardController } from '../employee-dashboard.controller';
import { EmployeeDashboardService } from '../employee-dashboard.service';
import { EmployeeGuard } from '../../common/guards/employee.guard';
import type { EmployeeDashboardData } from '../entities/employee-dashboard.entity';
import type { AuthUser } from '../../auth/interfaces/auth-user.interface';

const mockDashboard: EmployeeDashboardData = {
  today_attendance: { is_checked_in: false, check_in_time: null, check_out_time: null, duration_minutes: null },
  pending_requests_count: 0,
  next_holiday: null,
  upcoming_birthday: null,
  unread_notifications: 0,
  balance_summary: [],
};

const mockDashboardService = {
  getDashboard: jest.fn(),
};

const mockUser: AuthUser = { id: 'employee-uuid-001', type: 'employee' } as AuthUser;

describe('EmployeeDashboardController', () => {
  let controller: EmployeeDashboardController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [EmployeeDashboardController],
      providers: [{ provide: EmployeeDashboardService, useValue: mockDashboardService }],
    })
      .overrideGuard(EmployeeGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<EmployeeDashboardController>(EmployeeDashboardController);
    jest.clearAllMocks();
  });

  describe('getDashboard', () => {
    it('returns message and data using authenticated user id', async () => {
      mockDashboardService.getDashboard.mockResolvedValue(mockDashboard);

      const result = await controller.getDashboard(mockUser);

      expect(result).toEqual({ message: 'Dashboard summary retrieved', data: mockDashboard });
      expect(mockDashboardService.getDashboard).toHaveBeenCalledWith(mockUser.id);
    });

    it('propagates errors from the service', async () => {
      mockDashboardService.getDashboard.mockRejectedValue(new Error('DB down'));
      await expect(controller.getDashboard(mockUser)).rejects.toThrow('DB down');
    });
  });
});
