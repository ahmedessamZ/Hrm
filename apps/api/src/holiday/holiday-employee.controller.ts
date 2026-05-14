import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { HolidayService } from './holiday.service';
import { EmployeeHolidayQuerySchema } from '@hrm/dto';
import type { EmployeeHolidayQueryDto } from '@hrm/dto';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

@Controller('employee/holidays')
@UseGuards(EmployeeGuard)
export class HolidayEmployeeController {
  constructor(private readonly holidayService: HolidayService) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(EmployeeHolidayQuerySchema)) query: EmployeeHolidayQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    const { data } = await this.holidayService.listForEmployee(user.id, query);
    return { messageKey: 'holiday.list_retrieved', data };
  }
}
