import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  StorageDriver,
  STORAGE_DRIVER,
} from './drivers/storage-driver.interface';
import { FilesService } from './files.service';
import { FileResource } from '@hrm/types';
import { File } from '@prisma/client';

@Injectable()
export class StorageService {
  constructor(
    @Inject(STORAGE_DRIVER) private readonly driver: StorageDriver,
    private readonly filesService: FilesService,
  ) {}

  async upload(
    buffer: Buffer,
    mime: string,
    collection: string,
    originalName: string,
  ): Promise<File> {
    const { disk, path } = await this.driver.put(buffer, {
      mime,
      collection,
      originalName,
    });

    return this.filesService.create({
      originalName,
      mimeType: mime,
      size: buffer.length,
      disk,
      path,
      collection,
    });
  }

  async delete(fileId: string): Promise<void> {
    const file = await this.filesService.findById(fileId);
    if (!file) return;

    await this.driver.remove(file.disk, file.path);
    await this.filesService.delete(fileId);
  }

  async get(fileId: string): Promise<{ file: File; buffer: Buffer }> {
    const file = await this.filesService.findById(fileId);
    if (!file) {
      throw new NotFoundException(`File ${fileId} not found`);
    }
    const buffer = await this.driver.get(file.disk, file.path);
    return { file, buffer };
  }

  getUrl(file: File): string {
    return this.driver.url(file.disk, file.path);
  }

  toFileResource(file: File): FileResource {
    return {
      id: file.id,
      url: this.getUrl(file),
      original_name: file.originalName,
      mime_type: file.mimeType,
      size: file.size,
    };
  }
}
