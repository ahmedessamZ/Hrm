import { Module } from '@nestjs/common';
import { EmployeeController } from './employee.controller';
import { EmployeeService } from './employee.service';
import { EmployeeIdService } from './employee-id.service';
import { EmployeeImportService } from './employee-import.service';

@Module({
  controllers: [EmployeeController],
  providers: [EmployeeService, EmployeeIdService, EmployeeImportService],
  exports: [EmployeeService, EmployeeIdService],
})
export class EmployeeModule {}
