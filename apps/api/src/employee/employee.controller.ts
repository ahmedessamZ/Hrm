import {
  Controller,
  Get,
  Header,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  CreateEmployeeSchema,
  UpdateEmployeeSchema,
  EmployeeQuerySchema,
  AzureProvisioningSchema,
} from '@hrm/dto';
import type {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  EmployeeQueryDto,
  AzureProvisioningDto,
} from '@hrm/dto';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { EmployeeService } from './employee.service';
import { EmployeeImportService } from './employee-import.service';
import { AzureUserService } from '../azure/services/azure-user.service';

const IMPORT_ALLOWED_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
];

@Controller('admin/employees')
@UseGuards(AdminGuard, PermissionsGuard)
export class EmployeeController {
  constructor(
    private readonly employeeService: EmployeeService,
    private readonly employeeImportService: EmployeeImportService,
    private readonly azureUserService: AzureUserService,
  ) {}

  @Get()
  @Permissions(PERMISSIONS.EMPLOYEES_VIEW)
  @Header('Cache-Control', 'private, max-age=30')
  findAll(@Query(new ZodValidationPipe(EmployeeQuerySchema)) query: EmployeeQueryDto) {
    return this.employeeService.findAll(query);
  }

  @Get('active')
  @Permissions(PERMISSIONS.EMPLOYEES_VIEW)
  @Header('Cache-Control', 'private, max-age=60')
  listActive() {
    return this.employeeService.listActive();
  }

  @Post()
  @Permissions(PERMISSIONS.EMPLOYEES_CREATE)
  create(@Body(new ZodValidationPipe(CreateEmployeeSchema)) dto: CreateEmployeeDto) {
    return this.employeeService.create(dto);
  }

  @Post('import')
  @Permissions(PERMISSIONS.EMPLOYEES_IMPORT)
  @Throttle({ global: { limit: 5, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (IMPORT_ALLOWED_MIMES.includes(file.mimetype) || file.originalname.match(/\.(xlsx|csv)$/i)) {
          cb(null, true);
        } else {
          cb(new BadRequestException('Invalid file type. Use .xlsx or .csv'), false);
        }
      },
    }),
  )
  importEmployees(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException({ messageKey: 'document.file_required' });
    return this.employeeImportService.importFromFile(file);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.EMPLOYEES_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.employeeService.findById(id);
  }

  @Put(':id')
  @Permissions(PERMISSIONS.EMPLOYEES_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateEmployeeSchema)) dto: UpdateEmployeeDto,
  ) {
    return this.employeeService.update(id, dto);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.EMPLOYEES_DELETE)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.employeeService.softDelete(id);
  }

  @Get(':id/attendance')
  @Permissions(PERMISSIONS.ATTENDANCE_VIEW)
  getAttendance(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: string,
    @Query('per_page') perPage?: string,
  ) {
    return this.employeeService.listAttendance(id, {
      page: page ? parseInt(page, 10) : 1,
      per_page: perPage ? parseInt(perPage, 10) : 15,
    });
  }

  @Get(':id/requests')
  @Permissions(PERMISSIONS.LEAVE_VIEW)
  getRequests(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: string,
    @Query('per_page') perPage?: string,
  ) {
    return this.employeeService.listRequests(id, {
      page: page ? parseInt(page, 10) : 1,
      per_page: perPage ? parseInt(perPage, 10) : 15,
    });
  }

  @Post(':id/provision-azure')
  @Permissions(PERMISSIONS.AZURE_USERS_MANAGE)
  async provisionAzure(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(AzureProvisioningSchema)) dto: AzureProvisioningDto,
    @CurrentUser() actor: AuthUser,
  ) {
    const result = await this.azureUserService.provision(
      id,
      {
        displayName: dto.displayName,
        userPrincipalName: dto.upn,
        givenName: dto.givenName,
        surname: dto.surname,
        usageLocation: dto.usageLocation,
        managerAzureObjectId: dto.managerAzureObjectId ?? undefined,
        licenseSkuIds: dto.licenseSkuIds,
      },
      actor.id,
    );
    return {
      messageKey: 'azure.user_provisioned',
      data: { azureObjectId: result.azureUser.objectId, upn: result.azureUser.upn, steps: result.steps },
    };
  }
}
