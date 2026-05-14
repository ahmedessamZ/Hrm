import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { JiraEmployeeController } from '../jira-employee.controller';
import { JiraService } from '../jira.service';
import { EmployeeGuard } from '../../common/guards/employee.guard';
import type { AuthUser } from '../../auth/interfaces/auth-user.interface';

const fakeUser: AuthUser = { id: 'emp-1', type: 'employee', jti: 'test-jti' };

const fakeFilters = {
  status: 'all' as const,
  sort_by: 'updated' as const,
  sort_order: 'desc' as const,
  limit: 20,
};

const mockService = {
  listTasks: jest.fn(),
  getTaskDetailForEmployee: jest.fn(),
  executeTransitionForEmployee: jest.fn(),
};

describe('JiraEmployeeController (wiring)', () => {
  let controller: JiraEmployeeController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [JiraEmployeeController],
      providers: [{ provide: JiraService, useValue: mockService }],
    })
      .overrideGuard(EmployeeGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<JiraEmployeeController>(JiraEmployeeController);
    jest.clearAllMocks();
  });

  it('declares an employee/jira/tasks route base path', () => {
    const path = Reflect.getMetadata('path', JiraEmployeeController);
    expect(path).toBe('employee/jira/tasks');
  });

  it('applies EmployeeGuard at the class level', () => {
    const guards: unknown[] =
      Reflect.getMetadata('__guards__', JiraEmployeeController) ?? [];
    expect(guards).toContain(EmployeeGuard);
  });

  // ── GET / (US2 list) ────────────────────────────────────────────────────

  describe('GET /employee/jira/tasks', () => {
    it('returns the listTasks result wrapped in standard envelope', async () => {
      mockService.listTasks.mockResolvedValue({
        items: [
          {
            issue_key: 'HRM-1',
            summary: 'X',
            status: { name: 'In Progress', category: 'in_progress' },
            priority: null,
            type: { name: 'Story', icon_url: null },
            assignee: null,
            due_date: null,
            updated_at: '2026-04-25T10:00:00.000Z',
          },
        ],
        nextPageToken: 'cursor-2',
      });

      const result = await controller.list(fakeUser, fakeFilters);

      expect(mockService.listTasks).toHaveBeenCalledWith(fakeUser.id, fakeFilters);
      expect(result.message).toBe('Jira tasks retrieved');
      expect(result.data).toHaveLength(1);
      expect(result.meta).toEqual({ limit: 20, next_page_token: 'cursor-2' });
    });

    it('returns empty list (200) when listTasks resolves to empty items', async () => {
      mockService.listTasks.mockResolvedValue({ items: [], nextPageToken: null });

      const result = await controller.list(fakeUser, fakeFilters);

      expect(result.data).toEqual([]);
      expect(result.meta).toEqual({ limit: 20, next_page_token: null });
    });

    it('propagates 400 when Jira is not configured (listTasks throws)', async () => {
      mockService.listTasks.mockRejectedValue(
        new BadRequestException('Jira integration not configured'),
      );

      await expect(controller.list(fakeUser, fakeFilters)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  // ── GET /:issueKey (US3 detail) ────────────────────────────────────────

  describe('GET /employee/jira/tasks/:issueKey', () => {
    const detailFixture = {
      issue_key: 'HRM-123',
      summary: 'Implement auth',
      description: 'Implement login.',
      description_adf: { type: 'doc', version: 1, content: [] },
      status: { name: 'In Progress', category: 'in_progress' as const },
      priority: null,
      type: { name: 'Story', icon_url: null },
      assignee: null,
      reporter: null,
      due_date: null,
      labels: [],
      available_transitions: [{ id: '31', name: 'Done' }],
      created_at: '2026-04-01T08:00:00.000Z',
      updated_at: '2026-04-25T10:00:00.000Z',
    };

    it('returns the detail payload wrapped in standard envelope', async () => {
      mockService.getTaskDetailForEmployee.mockResolvedValue(detailFixture);

      const result = await controller.detail('HRM-123');

      expect(mockService.getTaskDetailForEmployee).toHaveBeenCalledWith('HRM-123');
      expect(result.message).toBe('Jira task retrieved');
      expect(result.data).toBe(detailFixture);
    });

    it('propagates 400 when Jira is not configured', async () => {
      mockService.getTaskDetailForEmployee.mockRejectedValue(
        new BadRequestException('Jira integration not configured'),
      );

      await expect(controller.detail('HRM-123')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('propagates 404 when the issue is missing in Jira', async () => {
      mockService.getTaskDetailForEmployee.mockRejectedValue(
        new NotFoundException('Jira issue not found'),
      );

      await expect(controller.detail('HRM-999')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  // ── PATCH /:issueKey/status (US4 status update) ────────────────────────

  describe('PATCH /employee/jira/tasks/:issueKey/status', () => {
    it('delegates to executeTransitionForEmployee and wraps the result', async () => {
      mockService.executeTransitionForEmployee.mockResolvedValue({
        issue_key: 'HRM-123',
        transition_id: '31',
      });

      const result = await controller.updateStatus('HRM-123', { transition_id: '31' });

      expect(mockService.executeTransitionForEmployee).toHaveBeenCalledWith('HRM-123', '31');
      expect(result).toEqual({
        message: 'Jira task status updated',
        data: { issue_key: 'HRM-123', transition_id: '31' },
      });
    });

    it('propagates 422 when the transition is invalid for the current state', async () => {
      mockService.executeTransitionForEmployee.mockRejectedValue(
        new UnprocessableEntityException('Invalid transition for this issue'),
      );

      await expect(
        controller.updateStatus('HRM-123', { transition_id: '999' }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('propagates 404 when the issue is missing in Jira', async () => {
      mockService.executeTransitionForEmployee.mockRejectedValue(
        new NotFoundException('Jira issue not found'),
      );

      await expect(
        controller.updateStatus('HRM-999', { transition_id: '31' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('propagates 400 when Jira is not configured', async () => {
      mockService.executeTransitionForEmployee.mockRejectedValue(
        new BadRequestException('Jira integration not configured'),
      );

      await expect(
        controller.updateStatus('HRM-123', { transition_id: '31' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
