import { Module } from '@nestjs/common';
import { HttpExceptionFilter } from './filters/http-exception.filter';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { ResponseInterceptor } from './interceptors/response.interceptor';
import { AdminGuard } from './guards/admin.guard';
import { EmployeeGuard } from './guards/employee.guard';
import { RolesGuard } from './guards/roles.guard';
import { PermissionsGuard } from './guards/permissions.guard';

// ZodValidationPipe is NOT registered here — it requires a ZodSchema constructor
// argument and is instantiated per-route: @Body(new ZodValidationPipe(schema))

@Module({
  providers: [ResponseInterceptor, LoggingInterceptor, HttpExceptionFilter, AdminGuard, EmployeeGuard, RolesGuard, PermissionsGuard],
  exports: [ResponseInterceptor, LoggingInterceptor, HttpExceptionFilter, AdminGuard, EmployeeGuard, RolesGuard, PermissionsGuard],
})
export class CommonModule {}
