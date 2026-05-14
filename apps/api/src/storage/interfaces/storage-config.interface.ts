export interface StorageConfig {
  driver: 'local' | 's3';
  localRoot: string;
  appUrl: string;
  s3?: {
    endpoint?: string;
    bucket?: string;
    region?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    publicUrlBase?: string;
  };
}
