import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  CreateMedicalRecordSchema,
  CreateMedicalRecordDto,
  UpdateMedicalRecordSchema,
  UpdateMedicalRecordDto,
  QueryMedicalRecordSchema,
  QueryMedicalRecordDto,
} from '@hrm/dto';
import { MedicalRecordService } from './medical-record.service';
import { serializeMedicalRecord } from './serializers/medical-record.serializer';

@Controller('admin/medical-records')
@UseGuards(AdminGuard, PermissionsGuard)
export class MedicalRecordController {
  constructor(private readonly medicalRecordService: MedicalRecordService) {}

  @Get()
  @Permissions(PERMISSIONS.MEDICAL_RECORDS_VIEW)
  async findAll(@Query(new ZodValidationPipe(QueryMedicalRecordSchema)) query: QueryMedicalRecordDto) {
    const { data, meta } = await this.medicalRecordService.findAll(query);
    return { messageKey: 'medical_record.list_retrieved', data: data.map(serializeMedicalRecord), meta };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.MEDICAL_RECORDS_CREATE)
  async create(@Body(new ZodValidationPipe(CreateMedicalRecordSchema)) dto: CreateMedicalRecordDto) {
    const record = await this.medicalRecordService.create(dto);
    return { messageKey: 'medical_record.created', data: serializeMedicalRecord(record) };
  }

  // Must be declared before GET /:id to avoid NestJS routing /:id catching 'employee'
  @Get('employee/:employeeId')
  @Permissions(PERMISSIONS.MEDICAL_RECORDS_VIEW)
  async findByEmployee(@Param('employeeId', ParseUUIDPipe) employeeId: string) {
    const records = await this.medicalRecordService.findByEmployee(employeeId);
    return { messageKey: 'medical_record.list_retrieved', data: records.map(serializeMedicalRecord) };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.MEDICAL_RECORDS_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const record = await this.medicalRecordService.findById(id);
    return { messageKey: 'medical_record.retrieved', data: serializeMedicalRecord(record) };
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.MEDICAL_RECORDS_UPDATE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateMedicalRecordSchema)) dto: UpdateMedicalRecordDto,
  ) {
    const record = await this.medicalRecordService.update(id, dto);
    return { messageKey: 'medical_record.updated', data: serializeMedicalRecord(record) };
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.MEDICAL_RECORDS_DELETE)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.medicalRecordService.remove(id);
    return { messageKey: 'medical_record.deleted' };
  }
}
