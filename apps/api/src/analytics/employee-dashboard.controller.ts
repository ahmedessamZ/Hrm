import { Controller, Get, UseGuards } from '@nestjs/common';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser } from '../auth/interfaces/auth-user.interface';
import { EmployeeDashboardService } from './employee-dashboard.service';

@Controller('employee/dashboard')
@UseGuards(EmployeeGuard)
export class EmployeeDashboardController {
  constructor(private readonly dashboardService: EmployeeDashboardService) {}

  @Get()
  async getDashboard(@CurrentUser() user: AuthUser) {
    return { message: 'Dashboard summary retrieved', data: await this.dashboardService.getDashboard(user.id) };
  }
}
