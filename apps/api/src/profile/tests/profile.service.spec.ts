/// <reference types="multer" />
import { NotFoundException } from '@nestjs/common';
import { ProfileService } from '../profile.service';

describe('ProfileService', () => {
  let service: ProfileService;
  let prisma: Record<string, any>;
  let storageService: Record<string, any>;

  const mockEmployee = {
    id: 'emp-uuid',
    employeeId: 'EMP-0001',
    name: 'Test User',
    email: 'test@example.com',
    personalEmail: null,
    phone: '+201234567890',
    businessPhone: null,
    dateOfBirth: null,
    gender: 'male',
    maritalStatus: null,
    nationalId: null,
    address: null,
    emergencyContactName: null,
    emergencyContactRelation: null,
    emergencyContactPhone: null,
    level: 'junior',
    contractType: 'permanent',
    companyDateOfJoining: new Date('2024-01-01'),
    status: 'active',
    socialInsuranceStatus: null,
    socialInsuranceNumber: null,
    avatarId: null,
    passwordSetAt: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    department: { id: 'dept-1', name: 'Engineering' },
    position: { id: 'pos-1', name: 'Backend Developer' },
    manager: null,
    avatar: null,
  };

  beforeEach(() => {
    prisma = {
      employee: {
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };
    storageService = {
      upload: jest.fn(),
      delete: jest.fn(),
      toFileResource: jest.fn().mockReturnValue({
        id: 'file-uuid',
        url: 'http://test/avatar.jpg',
        original_name: 'photo.jpg',
        mime_type: 'image/jpeg',
        size: 1024,
      }),
      getUrl: jest.fn().mockReturnValue('http://test/avatar.jpg'),
    };

    service = new ProfileService(prisma as never, storageService as never);
  });

  describe('findMe', () => {
    it('should return the employee profile', async () => {
      prisma.employee.findFirst.mockResolvedValue(mockEmployee);
      const result = await service.findMe('emp-uuid');
      expect(result.data.employee_id).toBe('EMP-0001');
    });

    it('should throw NotFoundException when not found', async () => {
      prisma.employee.findFirst.mockResolvedValue(null);
      await expect(service.findMe('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateMe', () => {
    it('should update only whitelisted fields', async () => {
      prisma.employee.findFirst.mockResolvedValue(mockEmployee);
      prisma.employee.update.mockResolvedValue({
        ...mockEmployee,
        phone: '+20999888777',
      });

      await service.updateMe('emp-uuid', { phone: '+20999888777' });

      const updateCall = prisma.employee.update.mock.calls[0][0];
      expect(updateCall.data.phone).toBe('+20999888777');
      // Should not have department, position, status, etc.
      expect(updateCall.data.departmentId).toBeUndefined();
      expect(updateCall.data.status).toBeUndefined();
    });
  });

  describe('replaceAvatar', () => {
    it('should upload new avatar and delete old one', async () => {
      prisma.employee.findFirst.mockResolvedValue({
        id: 'emp-uuid',
        avatarId: 'old-file-uuid',
      });
      storageService.upload.mockResolvedValue({
        id: 'new-file-uuid',
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        disk: 'local',
        path: 'avatars/new.jpg',
      });
      prisma.employee.update.mockResolvedValue({ id: 'emp-uuid' });

      const file = {
        buffer: Buffer.from('fake-image'),
        mimetype: 'image/jpeg',
        originalname: 'photo.jpg',
      } as Express.Multer.File;

      const result = await service.replaceAvatar('emp-uuid', file);

      expect(storageService.upload).toHaveBeenCalledWith(
        file.buffer,
        'image/jpeg',
        'avatars',
        'photo.jpg',
      );
      expect(storageService.delete).toHaveBeenCalledWith('old-file-uuid');
      expect(result.data.id).toBe('file-uuid');
    });

    it('should not delete old avatar if none exists', async () => {
      prisma.employee.findFirst.mockResolvedValue({
        id: 'emp-uuid',
        avatarId: null,
      });
      storageService.upload.mockResolvedValue({
        id: 'new-file-uuid',
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        disk: 'local',
        path: 'avatars/new.jpg',
      });
      prisma.employee.update.mockResolvedValue({ id: 'emp-uuid' });

      const file = {
        buffer: Buffer.from('fake'),
        mimetype: 'image/jpeg',
        originalname: 'photo.jpg',
      } as Express.Multer.File;

      await service.replaceAvatar('emp-uuid', file);

      expect(storageService.delete).not.toHaveBeenCalled();
    });
  });
});
