export interface StorageDriverPutOptions {
  mime: string;
  collection: string;
  originalName: string;
}

export interface StorageDriverPutResult {
  disk: string;
  path: string;
}

export interface StorageDriver {
  put(buffer: Buffer, opts: StorageDriverPutOptions): Promise<StorageDriverPutResult>;
  remove(disk: string, path: string): Promise<void>;
  url(disk: string, path: string): string;
  /**
   * Read file contents as a Buffer. Added for M11 Document API so that
   * authorization-gated downloads can stream bytes through NestJS instead of
   * handing out a raw storage URL that would bypass access control.
   */
  get(disk: string, path: string): Promise<Buffer>;
}

export const STORAGE_DRIVER = 'STORAGE_DRIVER';
