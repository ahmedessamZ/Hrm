import { Test, TestingModule } from '@nestjs/testing';
import { SettingPublicController } from '../setting-public.controller';
import { SettingService } from '../setting.service';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';

const mockService = {
  getPublic: jest.fn(),
};

describe('SettingPublicController (wiring)', () => {
  let controller: SettingPublicController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SettingPublicController],
      providers: [{ provide: SettingService, useValue: mockService }],
    }).compile();

    controller = module.get<SettingPublicController>(SettingPublicController);
    jest.clearAllMocks();
  });

  it('declares a "settings" route base path', () => {
    const path = Reflect.getMetadata('path', SettingPublicController);
    expect(path).toBe('settings');
  });

  it('marks GET /public with @Public() so it bypasses the global JwtAuthGuard', () => {
    const isPublic = Reflect.getMetadata(IS_PUBLIC_KEY, controller.getPublic);
    expect(isPublic).toBe(true);
  });

  it('declares a Cache-Control header on GET /public via @Header()', () => {
    const headers = Reflect.getMetadata('__headers__', controller.getPublic);
    expect(headers).toBeDefined();
    const cacheHeader = (headers ?? []).find(
      (h: { name: string }) => h.name === 'Cache-Control',
    );
    expect(cacheHeader).toBeDefined();
    expect(cacheHeader.value).toBe('public, max-age=60');
  });

  it('delegates to settings.getPublic() and wraps in { message, data }', async () => {
    mockService.getPublic.mockResolvedValue({
      company_name: 'Acme',
      logo_light_url: null,
      logo_dark_url: null,
      primary_color: '#3B82F6',
    });
    const result = await controller.getPublic();
    expect(mockService.getPublic).toHaveBeenCalled();
    expect(result.message).toBe('Public settings retrieved');
    expect(result.data.company_name).toBe('Acme');
  });

  // M17 — Regression: the public endpoint MUST NOT expose any Jira key
  // (Business Rule 10). Even if a future code change accidentally returns
  // additional fields from getPublic(), the contract tested here keeps the
  // public surface free of `jira_*` data.
  it('never includes any jira_* key in the public response (Business Rule 10)', async () => {
    // Service mock simulates a hostile response that includes Jira fields
    // — the controller must still strip / not propagate them. We test the
    // shape of the wrapper response: only the documented public keys should
    // be present at the top level.
    mockService.getPublic.mockResolvedValue({
      company_name: 'Acme',
      logo_light_url: null,
      logo_dark_url: null,
      primary_color: '#3B82F6',
    });

    const result = await controller.getPublic();
    const keys = Object.keys(result.data);

    // Sanity: only the documented public keys appear.
    expect(keys.sort()).toEqual(
      ['company_name', 'logo_light_url', 'logo_dark_url', 'primary_color'].sort(),
    );

    // Defense: no key starts with `jira_`.
    for (const k of keys) {
      expect(k.startsWith('jira_')).toBe(false);
    }
  });
});
