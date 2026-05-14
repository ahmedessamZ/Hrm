import { ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ApprovalService } from '../approval.service';

const makePrisma = () => ({
  request: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  requestApproval: {
    create: jest.fn(),
  },
  admin: {
    findUnique: jest.fn(),
  },
  employee: {
    findUnique: jest.fn(),
  },
});

function makeService(prisma: ReturnType<typeof makePrisma>): ApprovalService {
  const service = new ApprovalService(prisma as any, { generate: () => 'generated-id' } as any);
  return service;
}

const pendingHrRequest = {
  id: 'req-1',
  employeeId: 'emp-1',
  status: 'pending',
  currentStage: 'hr_review',
  workflowRequiresManagerApproval: false,
  workflowRequiresHrApproval: true,
  escalatedTo: null,
};

const pendingManagerRequest = {
  id: 'req-2',
  employeeId: 'emp-2',
  status: 'pending',
  currentStage: 'manager_review',
  workflowRequiresManagerApproval: true,
  workflowRequiresHrApproval: false,
  escalatedTo: null,
  employee: { id: 'emp-2', reportingTo: 'mgr-1', status: 'active' },
};

describe('ApprovalService', () => {
  describe('initialStageForSubmission', () => {
    let service: ApprovalService;
    beforeEach(() => {
      service = makeService(makePrisma());
    });

    it('auto-approves when both flags false', () => {
      const result = service.initialStageForSubmission(false, false, null);
      expect(result).toEqual({ status: 'approved', currentStage: null });
    });

    it('goes to hr_review when only HR required', () => {
      const result = service.initialStageForSubmission(false, true, null);
      expect(result).toEqual({ status: 'pending', currentStage: 'hr_review' });
    });

    it('goes to manager_review when manager required and reportingTo set', () => {
      const result = service.initialStageForSubmission(true, true, 'mgr-1');
      expect(result).toEqual({ status: 'pending', currentStage: 'manager_review' });
    });

    it('falls back to hr_review when manager required but reportingTo is null', () => {
      const result = service.initialStageForSubmission(true, true, null);
      expect(result).toEqual({ status: 'pending', currentStage: 'hr_review' });
    });

    it('auto-approves when manager only required but reportingTo null and hr not required', () => {
      const result = service.initialStageForSubmission(true, false, null);
      expect(result).toEqual({ status: 'approved', currentStage: null });
    });
  });

  describe('hrApprove', () => {
    it('approves a pending hr_review request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingHrRequest);
      prisma.requestApproval.create.mockResolvedValue({});
      prisma.request.update.mockResolvedValue({ ...pendingHrRequest, status: 'approved', currentStage: null });
      const service = makeService(prisma);

      const result = await service.hrApprove('req-1', 'admin-1');
      expect(result.status).toBe('approved');
      expect(prisma.requestApproval.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ stage: 'hr', action: 'approved' }) }),
      );
    });

    it('throws 422 when not at hr_review stage', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({
        ...pendingHrRequest,
        currentStage: 'manager_review',
      });
      const service = makeService(prisma);

      await expect(service.hrApprove('req-1', 'admin-1')).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('throws 404 when request not found', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(null);
      const service = makeService(prisma);
      await expect(service.hrApprove('req-1', 'admin-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('hrReject', () => {
    it('rejects with rejection_reason', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingHrRequest);
      prisma.requestApproval.create.mockResolvedValue({});
      prisma.request.update.mockResolvedValue({ ...pendingHrRequest, status: 'rejected', currentStage: null });
      const service = makeService(prisma);

      const result = await service.hrReject('req-1', 'admin-1', 'Not eligible');
      expect(result.status).toBe('rejected');
    });

    it('throws 422 when rejection_reason is empty', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingHrRequest);
      const service = makeService(prisma);
      await expect(service.hrReject('req-1', 'admin-1', '')).rejects.toThrow(
        UnprocessableEntityException,
      );
    });
  });

  describe('employeeCancel', () => {
    it('cancels own pending request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingHrRequest);
      prisma.request.update.mockResolvedValue({ ...pendingHrRequest, status: 'cancelled' });
      const service = makeService(prisma);

      const result = await service.employeeCancel('req-1', 'emp-1');
      expect(result.status).toBe('cancelled');
    });

    it('throws 403 when trying to cancel another employee request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingHrRequest);
      const service = makeService(prisma);
      await expect(service.employeeCancel('req-1', 'emp-other')).rejects.toThrow(ForbiddenException);
    });

    it('throws 422 for rejected request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({ ...pendingHrRequest, status: 'rejected' });
      const service = makeService(prisma);
      await expect(service.employeeCancel('req-1', 'emp-1')).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('allows cancel of escalated request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({
        ...pendingHrRequest,
        status: 'escalated',
        escalatedTo: 'admin-1',
      });
      prisma.request.update.mockResolvedValue({ status: 'cancelled' });
      const service = makeService(prisma);
      const result = await service.employeeCancel('req-1', 'emp-1');
      expect(result.status).toBe('cancelled');
    });
  });

  describe('adminCancel', () => {
    it('cancels pending request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingHrRequest);
      prisma.request.update.mockResolvedValue({ status: 'cancelled' });
      const service = makeService(prisma);
      const result = await service.adminCancel('req-1', 'admin-1');
      expect(result.status).toBe('cancelled');
    });

    it('cancels approved request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({ ...pendingHrRequest, status: 'approved', currentStage: null });
      prisma.request.update.mockResolvedValue({ status: 'cancelled' });
      const service = makeService(prisma);
      const result = await service.adminCancel('req-1', 'admin-1');
      expect(result.status).toBe('cancelled');
    });

    it('throws 422 for rejected request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({ ...pendingHrRequest, status: 'rejected' });
      const service = makeService(prisma);
      await expect(service.adminCancel('req-1', 'admin-1')).rejects.toThrow(
        UnprocessableEntityException,
      );
    });
  });

  describe('managerApprove', () => {
    it('advances to hr_review when workflow_requires_hr_approval is true', async () => {
      const prisma = makePrisma();
      const req = { ...pendingManagerRequest, workflowRequiresHrApproval: true };
      prisma.request.findUnique.mockResolvedValue(req);
      prisma.employee.findUnique.mockResolvedValue({ id: 'mgr-1', status: 'active' });
      prisma.requestApproval.create.mockResolvedValue({});
      prisma.request.update.mockResolvedValue({ ...req, currentStage: 'hr_review' });
      const service = makeService(prisma);

      const result = await service.managerApprove('req-2', 'mgr-1');
      expect(result.currentStage).toBe('hr_review');
      expect(result.status).toBe('pending');
    });

    it('finalizes to approved when workflow_requires_hr_approval is false', async () => {
      const prisma = makePrisma();
      const req = { ...pendingManagerRequest, workflowRequiresHrApproval: false };
      prisma.request.findUnique.mockResolvedValue(req);
      prisma.employee.findUnique.mockResolvedValue({ id: 'mgr-1', status: 'active' });
      prisma.requestApproval.create.mockResolvedValue({});
      prisma.request.update.mockResolvedValue({ ...req, status: 'approved', currentStage: null });
      const service = makeService(prisma);

      const result = await service.managerApprove('req-2', 'mgr-1');
      expect(result.status).toBe('approved');
    });

    it('throws 403 when caller is not direct manager', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingManagerRequest);
      const service = makeService(prisma);
      await expect(service.managerApprove('req-2', 'wrong-mgr')).rejects.toThrow(ForbiddenException);
    });

    it('throws 403 when caller is inactive', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingManagerRequest);
      prisma.employee.findUnique.mockResolvedValue({ id: 'mgr-1', status: 'inactive' });
      const service = makeService(prisma);
      await expect(service.managerApprove('req-2', 'mgr-1')).rejects.toThrow(ForbiddenException);
    });

    it('throws 422 when not at manager_review stage', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({
        ...pendingManagerRequest,
        currentStage: 'hr_review',
      });
      prisma.employee.findUnique.mockResolvedValue({ id: 'mgr-1', status: 'active' });
      const service = makeService(prisma);
      await expect(service.managerApprove('req-2', 'mgr-1')).rejects.toThrow(
        UnprocessableEntityException,
      );
    });
  });

  describe('managerReject', () => {
    it('rejects at manager_review stage', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingManagerRequest);
      prisma.employee.findUnique.mockResolvedValue({ id: 'mgr-1', status: 'active' });
      prisma.requestApproval.create.mockResolvedValue({});
      prisma.request.update.mockResolvedValue({ ...pendingManagerRequest, status: 'rejected' });
      const service = makeService(prisma);

      const result = await service.managerReject('req-2', 'mgr-1', 'Team coverage conflict');
      expect(result.status).toBe('rejected');
    });
  });

  describe('hrEscalate', () => {
    it('escalates to another admin', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingHrRequest);
      prisma.admin.findUnique.mockResolvedValue({ id: 'admin-2' });
      prisma.requestApproval.create.mockResolvedValue({});
      prisma.request.update.mockResolvedValue({
        ...pendingHrRequest,
        status: 'escalated',
        escalatedTo: 'admin-2',
      });
      const service = makeService(prisma);

      const result = await service.hrEscalate('req-1', 'admin-1', 'admin-2');
      expect(result.status).toBe('escalated');
      expect(result.escalatedTo).toBe('admin-2');
    });

    it('throws 422 when escalating to self', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingHrRequest);
      const service = makeService(prisma);
      await expect(service.hrEscalate('req-1', 'admin-1', 'admin-1')).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('throws 422 when escalating from non-hr stage', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({
        ...pendingHrRequest,
        currentStage: 'manager_review',
      });
      const service = makeService(prisma);
      await expect(service.hrEscalate('req-1', 'admin-1', 'admin-2')).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('throws 422 when target admin does not exist', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue(pendingHrRequest);
      prisma.admin.findUnique.mockResolvedValue(null);
      const service = makeService(prisma);
      await expect(service.hrEscalate('req-1', 'admin-1', 'admin-nonexistent')).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('throws 403 when non-escalated_to admin tries to approve escalated request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({
        ...pendingHrRequest,
        status: 'escalated',
        escalatedTo: 'admin-2',
      });
      const service = makeService(prisma);
      await expect(service.hrApprove('req-1', 'admin-3')).rejects.toThrow(ForbiddenException);
    });

    it('allows escalated_to admin to approve escalated request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({
        ...pendingHrRequest,
        status: 'escalated',
        escalatedTo: 'admin-2',
      });
      prisma.requestApproval.create.mockResolvedValue({});
      prisma.request.update.mockResolvedValue({ status: 'approved' });
      const service = makeService(prisma);
      const result = await service.hrApprove('req-1', 'admin-2');
      expect(result.status).toBe('approved');
    });

    it('any admin can cancel an escalated request', async () => {
      const prisma = makePrisma();
      prisma.request.findUnique.mockResolvedValue({
        ...pendingHrRequest,
        status: 'escalated',
        escalatedTo: 'admin-2',
      });
      prisma.request.update.mockResolvedValue({ status: 'cancelled' });
      const service = makeService(prisma);
      const result = await service.adminCancel('req-1', 'admin-3'); // Not admin-2
      expect(result.status).toBe('cancelled');
    });
  });
});
