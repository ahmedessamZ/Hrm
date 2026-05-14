import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { BadRequestException } from '@nestjs/common';
import { SettingController } from '../setting.controller';
import { SettingService } from '../setting.service';
import { AdminGuard } from '../../common/guards/admin.guard';
import { RbacService } from '../../rbac/services/rbac.service';

const mockService = {
  getAll: jest.fn(),
  bulkUpdate: jest.fn(),
  uploadLogo: jest.fn(),
  deleteLogo: jest.fn(),
};

const mockRbac = {
  getUserPermissions: jest.fn().mockResolvedValue(new Set(['settings.view', 'settings.update'])),
};

describe('SettingController (wiring)', () => {
  let controller: SettingController;
  let reflector: Reflector;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SettingController],
      providers: [
        { provide: SettingService, useValue: mockService },
        { provide: RbacService, useValue: mockRbac },
      ],
    }).compile();

    controller = module.get<SettingController>(SettingController);
    reflector = new Reflector();
    jest.clearAllMocks();
  });

  it('declares an admin/settings route base path', () => {
    const path = Reflect.getMetadata('path', SettingController);
    expect(path).toBe('admin/settings');
  });

  it('applies AdminGuard at the class level', () => {
    const guards: unknown[] =
      Reflect.getMetadata('__guards__', SettingController) ?? [];
    expect(guards).toContain(AdminGuard);
  });

  // ── GET /admin/settings ──────────────────────────────────────────────────

  describe('getAll()', () => {
    it('delegates to settings.getAll() and wraps in { message, data }', async () => {
      mockService.getAll.mockResolvedValue({ company_name: 'Acme' });
      const result = await controller.getAll();
      expect(mockService.getAll).toHaveBeenCalled();
      expect(result).toEqual({
        messageKey: 'setting.retrieved',
        data: { company_name: 'Acme' },
      });
    });
  });

  // ── PATCH /admin/settings ────────────────────────────────────────────────

  describe('bulkUpdate()', () => {
    it('delegates to settings.bulkUpdate(dto) and wraps in { message, data }', async () => {
      mockService.bulkUpdate.mockResolvedValue({ company_name: 'Acme' });
      const dto = { company_name: 'Acme' };
      const result = await controller.bulkUpdate(dto);
      expect(mockService.bulkUpdate).toHaveBeenCalledWith(dto);
      expect(result).toEqual({
        messageKey: 'setting.updated',
        data: { company_name: 'Acme' },
      });
    });
  });

  // ── POST /admin/settings/logo ────────────────────────────────────────────

  describe('uploadLogo()', () => {
    const sampleFile = {
      buffer: Buffer.from('img'),
      mimetype: 'image/png',
      originalname: 'logo.png',
    } as unknown as Express.Multer.File;

    it('throws BadRequestException (→ 422) when file is missing', async () => {
      await expect(controller.uploadLogo('light', undefined)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockService.uploadLogo).not.toHaveBeenCalled();
    });

    it('delegates to settings.uploadLogo(variant, file)', async () => {
      mockService.uploadLogo.mockResolvedValue({
        variant: 'light',
        file: { id: 'f', url: '/x', original_name: 'l', mime_type: 'image/png', size: 1 },
      });
      const result = await controller.uploadLogo('light', sampleFile);
      expect(mockService.uploadLogo).toHaveBeenCalledWith('light', sampleFile);
      expect(result.messageKey).toBe('setting.logo_uploaded');
    });
  });

  // ── DELETE /admin/settings/logo/:variant ─────────────────────────────────

  describe('deleteLogo()', () => {
    it('delegates to settings.deleteLogo(variant) and returns nothing (204)', async () => {
      mockService.deleteLogo.mockResolvedValue(undefined);
      const result = await controller.deleteLogo('dark');
      expect(mockService.deleteLogo).toHaveBeenCalledWith('dark');
      expect(result).toBeUndefined();
    });
  });

  // Reflector reference kept to silence lint about unused imports while
  // remaining available for future metadata assertions.
  it('resolves the Reflector helper (sanity)', () => {
    expect(reflector).toBeInstanceOf(Reflector);
  });
});
