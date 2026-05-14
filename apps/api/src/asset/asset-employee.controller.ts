import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { EmployeeAssetQuerySchema } from '@hrm/dto';
import type { EmployeeAssetQueryDto } from '@hrm/dto';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { AssetService } from './asset.service';

@Controller('employee/assets')
@UseGuards(EmployeeGuard)
export class AssetEmployeeController {
  constructor(private readonly assetService: AssetService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(EmployeeAssetQuerySchema)) query: EmployeeAssetQueryDto,
  ) {
    return this.assetService.listForEmployee(user.id, { page: query.page, limit: query.limit });
  }
}
