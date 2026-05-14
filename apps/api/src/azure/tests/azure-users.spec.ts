import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AzureUserService } from '../services/azure-user.service';
import { wouldCreateCycle } from '../utils/cycle-detection.util';

// ── Mock factory helpers ───────────────────────────────────────────────────

const mockPrisma = {
  azureUserMapping: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  employee: { update: jest.fn() },
};
const mockIdGen = { generate: () => 'generated-id' };
const mockGraph = {
  getUser: jest.fn(),
  createUser: jest.fn(),
  updateUser: jest.fn(),
  setManager: jest.fn(),
  removeManager: jest.fn(),
  getManager: jest.fn(),
  assignLicenses: jest.fn(),
  listDirectReports: jest.fn(),
  setMailboxForwarding: jest.fn(),
};
const mockAudit = { log: jest.fn().mockResolvedValue('audit-id') };
const mockBlacklist = { blacklist: jest.fn() };
const mockToken = { revokeAllUserTokens: jest.fn() };

function makeService() {
  return new AzureUserService(
    mockPrisma as never,
    mockIdGen as never,
    mockGraph as never,
    mockAudit as never,
    mockBlacklist as never,
    mockToken as never,
  );
}

const baseMapping = {
  id: 'map-1',
  azureObjectId: 'az-obj-1',
  azureUpn: 'john@contoso.com',
  employeeId: 'emp-1',
  employee: { id: 'emp-1', name: 'John', status: 'active' },
};

// ── wouldCreateCycle unit tests ────────────────────────────────────────────

describe('wouldCreateCycle', () => {
  it('returns true for self-reference', async () => {
    expect(await wouldCreateCycle('user-a', 'user-a', jest.fn())).toBe(true);
  });

  it('returns true for direct cycle (A→B→A)', async () => {
    const getManager = jest.fn().mockResolvedValueOnce('user-a').mockResolvedValue(null);
    expect(await wouldCreateCycle('user-a', 'user-b', getManager)).toBe(true);
  });

  it('returns false for linear chain with no cycle', async () => {
    const getManager = jest.fn()
      .mockResolvedValueOnce('user-c') // user-b's manager is user-c
      .mockResolvedValueOnce(null);    // user-c has no manager
    expect(await wouldCreateCycle('user-a', 'user-b', getManager)).toBe(false);
  });

  it('short-circuits at MAX_CYCLE_DEPTH without returning true', async () => {
    let depth = 0;
    const getManager = jest.fn().mockImplementation(() => {
      depth++;
      return Promise.resolve(`user-${depth}`);
    });
    const result = await wouldCreateCycle('user-never', 'user-0', getManager);
    expect(result).toBe(false);
    expect(depth).toBeLessThanOrEqual(50);
  });
});

// ── AzureUserService.deactivate ────────────────────────────────────────────

describe('AzureUserService.deactivate', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws NotFoundException when mapping does not exist', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(null);
    await expect(makeService().deactivate('bad-id', {} as never, 'admin-1')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException when user is already deactivated', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.getUser.mockResolvedValue({ accountEnabled: false, assignedLicenses: [] });
    await expect(makeService().deactivate('map-1', {} as never, 'admin-1')).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when replacement manager is disabled', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.getUser
      .mockResolvedValueOnce({ accountEnabled: true, assignedLicenses: [] }) // target user
      .mockResolvedValueOnce({ accountEnabled: false }); // replacement manager
    mockGraph.listDirectReports.mockResolvedValue([]);
    await expect(
      makeService().deactivate(
        'map-1',
        { reassignDirectReports: true, replacementManagerAzureObjectId: 'mgr-disabled' } as never,
        'admin-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when replacement is a direct report', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.getUser
      .mockResolvedValueOnce({ accountEnabled: true, assignedLicenses: [] })
      .mockResolvedValueOnce({ accountEnabled: true });
    mockGraph.listDirectReports.mockResolvedValue([{ id: 'dr-1', userPrincipalName: 'dr@contoso.com', displayName: 'DR' }]);
    await expect(
      makeService().deactivate(
        'map-1',
        { reassignDirectReports: true, replacementManagerAzureObjectId: 'dr-1' } as never,
        'admin-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('completes all steps and invalidates session on success', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.getUser.mockResolvedValue({ accountEnabled: true, assignedLicenses: [] });
    mockGraph.updateUser.mockResolvedValue({});
    mockGraph.listDirectReports.mockResolvedValue([]);
    mockPrisma.employee.update.mockResolvedValue({});

    const result = await makeService().deactivate(
      'map-1',
      { removeLicenses: false, reassignDirectReports: false, forwardEmail: false } as never,
      'admin-1',
    );

    expect(result.steps.find((s) => s.name === 'disable_account')?.status).toBe('success');
    expect(result.steps.find((s) => s.name === 'terminate_hrm')?.status).toBe('success');
    expect(mockBlacklist.blacklist).toHaveBeenCalledWith(expect.stringContaining('user:emp-1'), expect.any(Date));
    expect(mockToken.revokeAllUserTokens).toHaveBeenCalledWith('emp-1', 'employee');
    expect(mockAudit.log).toHaveBeenCalled();
  });

  it('marks terminate_hrm as failed but does not throw when step 5 errors', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.getUser.mockResolvedValue({ accountEnabled: true, assignedLicenses: [] });
    mockGraph.updateUser.mockResolvedValue({});
    mockPrisma.employee.update.mockRejectedValue(new Error('DB timeout'));

    const result = await makeService().deactivate(
      'map-1',
      { removeLicenses: false, reassignDirectReports: false, forwardEmail: false } as never,
      'admin-1',
    );

    const terminateStep = result.steps.find((s) => s.name === 'terminate_hrm');
    expect(terminateStep?.status).toBe('failed');
    expect(terminateStep?.error).toContain('DB timeout');
  });
});

// ── AzureUserService.terminateEmployee ────────────────────────────────────

describe('AzureUserService.terminateEmployee', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws NotFoundException for unknown mapping', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(null);
    await expect(makeService().terminateEmployee('bad-id', 'admin-1')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException when mapping has no employeeId', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue({ ...baseMapping, employeeId: null });
    await expect(makeService().terminateEmployee('map-1', 'admin-1')).rejects.toThrow(BadRequestException);
  });

  it('updates employee status and logs audit on success', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockPrisma.employee.update.mockResolvedValue({});

    const result = await makeService().terminateEmployee('map-1', 'admin-1');

    expect(result.terminated).toBe(true);
    expect(mockPrisma.employee.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'emp-1' } }),
    );
    expect(mockAudit.log).toHaveBeenCalled();
  });
});

// ── AzureUserService.updateManager ────────────────────────────────────────

describe('AzureUserService.updateManager', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws NotFoundException for unknown mapping', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(null);
    await expect(makeService().updateManager('bad-id', 'mgr-1', 'admin-1')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException for self-reference', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    await expect(
      makeService().updateManager('map-1', baseMapping.azureObjectId, 'admin-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when proposed manager is disabled', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.getUser.mockResolvedValue({ accountEnabled: false });
    await expect(makeService().updateManager('map-1', 'mgr-disabled', 'admin-1')).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when manager assignment creates a cycle', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.getUser.mockResolvedValue({ accountEnabled: true, userPrincipalName: 'mgr@contoso.com' });
    // mgr-1's manager chain leads back to az-obj-1
    mockGraph.getManager
      .mockResolvedValueOnce(baseMapping.azureObjectId)
      .mockResolvedValue(null);
    await expect(makeService().updateManager('map-1', 'mgr-1', 'admin-1')).rejects.toThrow(BadRequestException);
  });

  it('removes manager when newManagerAzureObjectId is null', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.removeManager.mockResolvedValue(undefined);

    const result = await makeService().updateManager('map-1', null, 'admin-1');

    expect(result.updated).toBe(true);
    expect(result.newManagerUpn).toBeNull();
    expect(mockGraph.removeManager).toHaveBeenCalledWith(baseMapping.azureObjectId);
  });

  it('sets manager when valid, active, and no cycle', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.getUser.mockResolvedValue({ accountEnabled: true, userPrincipalName: 'boss@contoso.com' });
    mockGraph.getManager.mockResolvedValue(null);
    mockGraph.setManager.mockResolvedValue(undefined);

    const result = await makeService().updateManager('map-1', 'mgr-valid', 'admin-1');

    expect(result.updated).toBe(true);
    expect(result.newManagerUpn).toBe('boss@contoso.com');
    expect(mockGraph.setManager).toHaveBeenCalledWith(baseMapping.azureObjectId, 'mgr-valid');
  });
});

// ── AzureUserService.manageLicenses ───────────────────────────────────────

describe('AzureUserService.manageLicenses', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws NotFoundException for unknown mapping', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(null);
    await expect(makeService().manageLicenses('bad', [], [], 'admin-1')).rejects.toThrow(NotFoundException);
  });

  it('calls assignLicenses with correct sku arrays and logs audit', async () => {
    mockPrisma.azureUserMapping.findUnique.mockResolvedValue(baseMapping);
    mockGraph.assignLicenses.mockResolvedValue(undefined);

    const result = await makeService().manageLicenses('map-1', ['sku-a'], ['sku-b'], 'admin-1');

    expect(mockGraph.assignLicenses).toHaveBeenCalledWith(baseMapping.azureObjectId, ['sku-a'], ['sku-b']);
    expect(result.added).toEqual(['sku-a']);
    expect(result.removed).toEqual(['sku-b']);
    expect(mockAudit.log).toHaveBeenCalled();
  });
});

// ── AzureUserService.provision ────────────────────────────────────────────

describe('AzureUserService.provision', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws ConflictException when employee already has a mapping', async () => {
    mockPrisma.azureUserMapping.findFirst.mockResolvedValue(baseMapping);
    await expect(
      makeService().provision('emp-1', { displayName: 'John', userPrincipalName: 'john@contoso.com' } as never, 'admin-1'),
    ).rejects.toThrow(ConflictException);
  });

  it('creates Azure user, mapping, and returns provisioning result', async () => {
    mockPrisma.azureUserMapping.findFirst
      .mockResolvedValueOnce(null) // no existing mapping
      .mockResolvedValueOnce(baseMapping); // after creation
    mockGraph.createUser.mockResolvedValue({ id: 'az-obj-new', userPrincipalName: 'new@contoso.com', displayName: 'New User' });
    mockPrisma.azureUserMapping.create.mockResolvedValue(baseMapping);

    const result = await makeService().provision(
      'emp-1',
      { displayName: 'New User', userPrincipalName: 'new@contoso.com' } as never,
      'admin-1',
    );

    expect(result.azureUser.objectId).toBe('az-obj-new');
    expect(result.azureUser.upn).toBe('new@contoso.com');
    expect(mockGraph.createUser).toHaveBeenCalled();
    expect(mockAudit.log).toHaveBeenCalled();
  });
});
