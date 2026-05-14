import { Test, TestingModule } from '@nestjs/testing';
import { BadGatewayException } from '@nestjs/common';
import { JiraController } from '../jira.controller';
import { JiraService } from '../jira.service';
import { AdminGuard } from '../../common/guards/admin.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

const mockService = {
  testConnection: jest.fn(),
  loadConfigForCaller: jest.fn(),
};

describe('JiraController (wiring)', () => {
  let controller: JiraController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [JiraController],
      providers: [{ provide: JiraService, useValue: mockService }],
    })
      .overrideGuard(AdminGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(PermissionsGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<JiraController>(JiraController);
    jest.clearAllMocks();
  });

  it('declares an admin/jira route base path', () => {
    const path = Reflect.getMetadata('path', JiraController);
    expect(path).toBe('admin/jira');
  });

  it('applies AdminGuard at the class level', () => {
    const guards: unknown[] =
      Reflect.getMetadata('__guards__', JiraController) ?? [];
    expect(guards).toContain(AdminGuard);
  });

  describe('POST /admin/jira/test-connection', () => {
    const successResult = {
      project_name: 'HRM Project',
      project_key: 'HRM',
      server_info: 'Jira Cloud',
    };

    it('forwards an empty body to service.testConnection (service handles fallback to stored creds)', async () => {
      mockService.testConnection.mockResolvedValue(successResult);

      const result = await controller.testConnection({} as never);

      expect(mockService.testConnection).toHaveBeenCalledWith({});
      expect(result).toEqual({
        message: 'Jira connection successful',
        data: successResult,
      });
    });

    it('forwards the validated dto to service.testConnection (service maps snake_case → JiraConfig internally)', async () => {
      mockService.testConnection.mockResolvedValue(successResult);

      const dto = {
        jira_api_url: 'https://co.atlassian.net',
        jira_email: 'svc@co.com',
        jira_api_token: 'tok-XYZ',
        jira_project_key: 'HRM',
      };
      await controller.testConnection(dto as never);

      expect(mockService.testConnection).toHaveBeenCalledWith(dto);
    });

    it('propagates BadGatewayException from the service', async () => {
      mockService.testConnection.mockRejectedValue(
        new BadGatewayException('Jira authentication failed'),
      );
      await expect(
        controller.testConnection({} as never),
      ).rejects.toBeInstanceOf(BadGatewayException);
    });

    it('returns HTTP 200 (not 201) on success — verified via @HttpCode metadata', () => {
      const httpCode = Reflect.getMetadata(
        '__httpCode__',
        controller.testConnection,
      );
      // NestJS internally stores the @HttpCode value; 200 is the spec expectation
      expect(httpCode).toBe(200);
    });
  });
});
