import { Module } from '@nestjs/common';
import { EmployeeModule } from '../employee/employee.module';
import { AssetController } from './asset.controller';
import { AssetEmployeeController } from './asset-employee.controller';
import { AssetService } from './asset.service';

@Module({
  imports: [EmployeeModule],
  controllers: [AssetController, AssetEmployeeController],
  providers: [AssetService],
})
export class AssetModule {}
