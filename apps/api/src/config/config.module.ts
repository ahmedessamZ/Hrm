import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { envSchema } from './env.validation';

@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      validate: (config: Record<string, unknown>) => {
        const result = envSchema.safeParse(config);
        if (!result.success) {
          const messages = result.error.errors
            .map((e) => `  ${e.path.join('.') || 'root'}: ${e.message}`)
            .join('\n');
          throw new Error(`Environment validation failed:\n${messages}`);
        }
        return result.data;
      },
    }),
  ],
})
export class ConfigModule {}
