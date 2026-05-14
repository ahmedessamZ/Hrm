import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { STORAGE_DRIVER } from './drivers/storage-driver.interface';
import { LocalStorageDriver } from './drivers/local.driver';
import { S3StorageDriver } from './drivers/s3.driver';
import { FilesService } from './files.service';
import { StorageService } from './storage.service';
import { EnvConfig } from '../config/env.validation';

@Global()
@Module({
  providers: [
    {
      provide: STORAGE_DRIVER,
      useFactory: (config: ConfigService<EnvConfig, true>) => {
        const driver = config.get('STORAGE_DRIVER', { infer: true });
        if (driver === 's3') {
          return new S3StorageDriver({
            endpoint: config.get('S3_ENDPOINT', { infer: true }),
            bucket: config.get('S3_BUCKET', { infer: true })!,
            region: config.get('S3_REGION', { infer: true })!,
            accessKeyId: config.get('S3_ACCESS_KEY_ID', { infer: true })!,
            secretAccessKey: config.get('S3_SECRET_ACCESS_KEY', { infer: true })!,
            publicUrlBase: config.get('S3_PUBLIC_URL_BASE', { infer: true }),
          });
        }
        return new LocalStorageDriver(
          config.get('STORAGE_LOCAL_ROOT', { infer: true }),
          config.get('APP_URL', { infer: true }),
        );
      },
      inject: [ConfigService],
    },
    FilesService,
    StorageService,
  ],
  exports: [StorageService, FilesService],
})
export class StorageModule {}
