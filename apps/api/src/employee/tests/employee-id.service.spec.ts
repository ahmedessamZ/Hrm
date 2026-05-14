import { EmployeeIdService } from '../employee-id.service';

describe('EmployeeIdService', () => {
  let service: EmployeeIdService;
  let prisma: Record<string, any>;

  beforeEach(() => {
    prisma = {
      $transaction: jest.fn(),
    };
    service = new EmployeeIdService(prisma as never);
  });

  it('should generate EMP-0001 when no employees exist', async () => {
    prisma.$transaction.mockImplementation(async (cb: (tx: any) => Promise<string>) => {
      const tx = {
        $executeRaw: jest.fn().mockResolvedValue(undefined),
        $queryRaw: jest.fn().mockResolvedValue([{ max_num: 0 }]),
      };
      return cb(tx);
    });

    const id = await service.generate();
    expect(id).toBe('EMP-0001');
  });

  it('should increment from the highest existing ID', async () => {
    prisma.$transaction.mockImplementation(async (cb: (tx: any) => Promise<string>) => {
      const tx = {
        $executeRaw: jest.fn().mockResolvedValue(undefined),
        $queryRaw: jest.fn().mockResolvedValue([{ max_num: 42 }]),
      };
      return cb(tx);
    });

    const id = await service.generate();
    expect(id).toBe('EMP-0043');
  });

  it('should zero-pad the numeric portion to 4 digits', async () => {
    prisma.$transaction.mockImplementation(async (cb: (tx: any) => Promise<string>) => {
      const tx = {
        $executeRaw: jest.fn().mockResolvedValue(undefined),
        $queryRaw: jest.fn().mockResolvedValue([{ max_num: 9 }]),
      };
      return cb(tx);
    });

    const id = await service.generate();
    expect(id).toBe('EMP-0010');
  });

  it('should handle IDs beyond 4 digits', async () => {
    prisma.$transaction.mockImplementation(async (cb: (tx: any) => Promise<string>) => {
      const tx = {
        $executeRaw: jest.fn().mockResolvedValue(undefined),
        $queryRaw: jest.fn().mockResolvedValue([{ max_num: 9999 }]),
      };
      return cb(tx);
    });

    const id = await service.generate();
    expect(id).toBe('EMP-10000');
  });
});
