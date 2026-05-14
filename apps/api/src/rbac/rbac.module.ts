import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { RbacService } from './services/rbac.service';
import { SeedService } from './services/seed.service';

@Global()
@Module({
  imports:   [PrismaModule],
  providers: [RbacService, SeedService],
  exports:   [RbacService, SeedService],
})
export class RbacModule {}
