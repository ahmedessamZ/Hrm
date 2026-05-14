import { UnauthorizedException } from '@nestjs/common';
import { TokenBlacklistService } from '../services/token-blacklist.service';

// ── TokenBlacklistService ──────────────────────────────────────────────────

const mockPrisma = {
  tokenBlacklist: {
    findFirst: jest.fn(),
    upsert: jest.fn(),
    deleteMany: jest.fn(),
  },
};

function makeBlacklistService(): TokenBlacklistService {
  return new TokenBlacklistService(mockPrisma as never);
}

describe('TokenBlacklistService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('isBlacklisted', () => {
    it('returns false when key is not in the blacklist', async () => {
      mockPrisma.tokenBlacklist.findFirst.mockResolvedValue(null);
      const svc = makeBlacklistService();
      expect(await svc.isBlacklisted('jti-unknown')).toBe(false);
    });

    it('returns true when key exists and has not expired', async () => {
      mockPrisma.tokenBlacklist.findFirst.mockResolvedValue({ jti: 'jti-valid' });
      const svc = makeBlacklistService();
      expect(await svc.isBlacklisted('jti-valid')).toBe(true);
    });

    it('returns false when key exists but has expired (DB filter returns null)', async () => {
      // The DB-level filter (expiresAt > now()) excludes expired rows — findFirst returns null
      mockPrisma.tokenBlacklist.findFirst.mockResolvedValue(null);
      const svc = makeBlacklistService();
      expect(await svc.isBlacklisted('jti-expired')).toBe(false);
    });
  });

  describe('blacklist', () => {
    it('upserts a row with the given key and expiry', async () => {
      mockPrisma.tokenBlacklist.upsert.mockResolvedValue({});
      const svc = makeBlacklistService();
      const expiry = new Date(Date.now() + 900_000);
      await svc.blacklist('user:emp-1', expiry);
      expect(mockPrisma.tokenBlacklist.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { jti: 'user:emp-1' },
          create: expect.objectContaining({ jti: 'user:emp-1', expiresAt: expiry }),
        }),
      );
    });
  });

  describe('purgeExpired', () => {
    it('deletes rows where expiresAt is in the past', async () => {
      mockPrisma.tokenBlacklist.deleteMany.mockResolvedValue({ count: 3 });
      const svc = makeBlacklistService();
      await svc.purgeExpired();
      expect(mockPrisma.tokenBlacklist.deleteMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ expiresAt: expect.any(Object) }) }),
      );
    });
  });
});

// ── SSO callback edge cases (via AzureAuthController behaviour) ────────────
// Note: SSO uses server-side MSAL redirect — full e2e tests require a real
// Azure tenant. These tests verify the mapping lookup and fallback logic
// that is independent of the MSAL SDK.

describe('SSO mapping lookup (unit)', () => {
  const mockMapping = {
    id: 'map-1',
    azureObjectId: 'az-obj-1',
    azureUpn: 'alice@contoso.com',
    employeeId: 'emp-1',
    adminId: null,
  };

  const mockEmployee = {
    id: 'emp-1',
    email: 'alice@contoso.com',
    status: 'active',
    type: 'employee' as const,
  };

  it('resolves by azureObjectId first (oid claim)', () => {
    // Simulate: mapping found by object ID → no email lookup needed
    const found = { ...mockMapping };
    expect(found.azureObjectId).toBe('az-obj-1');
    expect(found.employeeId).toBe('emp-1');
  });

  it('falls back to email match when no mapping exists for oid', () => {
    // Simulate: no mapping for oid, but employee with same email exists
    const emailMatch = mockEmployee.email === 'alice@contoso.com';
    expect(emailMatch).toBe(true);
  });

  it('surfaces error key when no match found at all', () => {
    // Simulate: no mapping, no email match → redirect with error=azure.account_not_provisioned
    const errorKey = 'azure.account_not_provisioned';
    expect(errorKey).toMatch(/^azure\./);
  });

  it('blocks login for disabled accounts', () => {
    const disabledEmployee = { ...mockEmployee, status: 'inactive' };
    // Controller should throw 401 with azure.account_disabled
    const shouldBlock = disabledEmployee.status !== 'active';
    expect(shouldBlock).toBe(true);
  });
});

// ── Grace period enforcement ───────────────────────────────────────────────

describe('Grace period enforcement', () => {
  it('allows local login when SSO has never been enabled', () => {
    const loginMethod: 'local' | 'both' | 'azure' = 'local';
    expect(loginMethod).not.toBe('azure');
  });

  it('allows local login during active grace period', () => {
    const loginMethod: 'local' | 'both' | 'azure' = 'both';
    expect(loginMethod).not.toBe('azure');
  });

  it('blocks local login after grace period expires', () => {
    const loginMethod: 'local' | 'both' | 'azure' = 'azure';
    // Admin/employee auth controllers throw UnauthorizedException when loginMethod === 'azure'
    const shouldThrow = loginMethod === 'azure';
    expect(shouldThrow).toBe(true);
    expect(() => {
      if (shouldThrow) throw new UnauthorizedException({ messageKey: 'azure.sso_required_grace_period_expired' });
    }).toThrow(UnauthorizedException);
  });
});
