import { Injectable, Logger } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { Readable } from 'stream';
import { v4 as uuidv4 } from 'uuid';
import {
  StorageDriver,
  StorageDriverPutOptions,
  StorageDriverPutResult,
} from './storage-driver.interface';

@Injectable()
export class S3StorageDriver implements StorageDriver {
  private readonly logger = new Logger(S3StorageDriver.name);
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicUrlBase?: string;

  constructor(config: {
    endpoint?: string;
    bucket: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    publicUrlBase?: string;
  }) {
    this.bucket = config.bucket;
    this.publicUrlBase = config.publicUrlBase;
    this.client = new S3Client({
      region: config.region,
      endpoint: config.endpoint || undefined,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: !!config.endpoint,
    });
  }

  async put(buffer: Buffer, opts: StorageDriverPutOptions): Promise<StorageDriverPutResult> {
    const ext = opts.originalName.split('.').pop()?.toLowerCase() || 'bin';
    const key = `${opts.collection}/${uuidv4()}.${ext}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: opts.mime,
      }),
    );

    return { disk: this.bucket, path: key };
  }

  async remove(disk: string, filePath: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: disk, Key: filePath }),
      );
    } catch (err) {
      this.logger.warn(`Failed to delete S3 object ${disk}/${filePath}: ${err}`);
    }
  }

  url(disk: string, filePath: string): string {
    if (this.publicUrlBase) {
      return `${this.publicUrlBase}/${filePath}`;
    }
    // Fall back to a simple URL (caller can use getSignedUrl for private buckets)
    return `https://${disk}.s3.amazonaws.com/${filePath}`;
  }

  async get(disk: string, filePath: string): Promise<Buffer> {
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: disk, Key: filePath }),
    );
    const body = response.Body as Readable | undefined;
    if (!body) {
      throw new Error(`Empty body returned from S3 for ${disk}/${filePath}`);
    }
    const chunks: Buffer[] = [];
    for await (const chunk of body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
}
