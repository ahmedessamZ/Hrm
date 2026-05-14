import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsController } from '../analytics.controller';
import { AnalyticsService } from '../analytics.service';
import { AdminGuard } from '../../common/guards/admin.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import type { AdminOverviewData } from '../entities/admin-overview.entity';

const mockOverview: AdminOverviewData = {
  headcount: 50,
  is_working_day: true,
  active_today: 40,
  absent_today: 10,
  pending_requests: 3,
  open_positions: 2,
  upcoming_birthdays: [],
  attendance_rate_this_month: 92.5,
};

const mockAnalyticsService = {
  getOverview: jest.fn(),
};

describe('AnalyticsController', () => {
  let controller: AnalyticsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AnalyticsController],
      providers: [{ provide: AnalyticsService, useValue: mockAnalyticsService }],
    })
      .overrideGuard(AdminGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(PermissionsGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AnalyticsController>(AnalyticsController);
    jest.clearAllMocks();
  });

  describe('getOverview', () => {
    it('returns message and data from AnalyticsService.getOverview()', async () => {
      mockAnalyticsService.getOverview.mockResolvedValue(mockOverview);

      const result = await controller.getOverview();

      expect(result).toEqual({ messageKey: 'analytics.overview_retrieved', data: mockOverview });
      expect(mockAnalyticsService.getOverview).toHaveBeenCalledTimes(1);
    });

    it('propagates errors from the service', async () => {
      mockAnalyticsService.getOverview.mockRejectedValue(new Error('DB down'));
      await expect(controller.getOverview()).rejects.toThrow('DB down');
    });
  });
});
