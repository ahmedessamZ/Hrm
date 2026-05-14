import { Injectable } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  StorageDriver,
  StorageDriverPutOptions,
  StorageDriverPutResult,
} from './storage-driver.interface';

@Injectable()
export class LocalStorageDriver implements StorageDriver {
  constructor(
    private readonly localRoot: string,
    private readonly appUrl: string,
  ) {}

  async put(buffer: Buffer, opts: StorageDriverPutOptions): Promise<StorageDriverPutResult> {
    const ext = this.extractExtension(opts.originalName, opts.mime);
    const filename = `${uuidv4()}.${ext}`;
    const dir = path.join(this.localRoot, opts.collection);
    await fs.mkdir(dir, { recursive: true });
    const filePath = path.join(dir, filename);
    await fs.writeFile(filePath, buffer);
    return { disk: 'local', path: `${opts.collection}/${filename}` };
  }

  async remove(_disk: string, filePath: string): Promise<void> {
    const fullPath = path.join(this.localRoot, filePath);
    await fs.unlink(fullPath).catch(() => {
      // File may already be deleted — ignore
    });
  }

  url(_disk: string, filePath: string): string {
    return `${this.appUrl}/uploads/${filePath}`;
  }

  async get(_disk: string, filePath: string): Promise<Buffer> {
    const fullPath = path.join(this.localRoot, filePath);
    return fs.readFile(fullPath);
  }

  private extractExtension(originalName: string, mime: string): string {
    const fromName = originalName.split('.').pop()?.toLowerCase();
    if (fromName && fromName.length <= 5) return fromName;
    const mimeMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'application/pdf': 'pdf',
      'text/csv': 'csv',
    };
    return mimeMap[mime] || 'bin';
  }
}
