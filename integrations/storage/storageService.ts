import fs from 'fs';
import path from 'path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl as awsGetSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from '../../config/env';
import { ApiError } from '../../utils/ApiError';
import { logger } from '../../utils/logger';

export interface IStorageService {
  upload(
    file: Express.Multer.File,
    targetPath: string,
  ): Promise<{ url: string; key: string }>;
  delete(key: string): Promise<void>;
  getSignedUrl(key: string, expiresIn: number): Promise<string>;
}

function sanitizeStorageKey(rawKey: string): string {
  const normalized = path.posix
    .normalize(rawKey.replace(/\\/g, '/'))
    .replace(/^(\.\.(\/|$))+/, '')
    .replace(/^\/+/, '');

  if (!normalized || normalized === '.') {
    throw ApiError.badRequest('Invalid storage object key');
  }
  return normalized;
}

async function readFileBytes(file: Express.Multer.File): Promise<Buffer> {
  if (file.buffer) {
    return file.buffer;
  }
  if (file.path) {
    return fs.promises.readFile(file.path);
  }
  throw ApiError.badRequest('Uploaded file payload is empty');
}

export class LocalStorageService implements IStorageService {
  private readonly baseDir: string;

  constructor(basePath = config.storage.localPath) {
    this.baseDir = path.resolve(basePath);
  }

  private resolveSafePath(key: string): { safeKey: string; fullPath: string } {
    const safeKey = sanitizeStorageKey(key);
    const fullPath = path.resolve(this.baseDir, safeKey);

    if (
      fullPath !== this.baseDir &&
      !fullPath.startsWith(this.baseDir + path.sep)
    ) {
      throw ApiError.badRequest('Invalid storage path traversal');
    }

    return { safeKey, fullPath };
  }

  public async upload(
    file: Express.Multer.File,
    targetPath: string,
  ): Promise<{ url: string; key: string }> {
    const { safeKey, fullPath } = this.resolveSafePath(targetPath);
    await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });

    if (file.buffer) {
      await fs.promises.writeFile(fullPath, file.buffer);
    } else if (file.path) {
      const sourcePath = path.resolve(file.path);
      if (sourcePath !== fullPath) {
        try {
          await fs.promises.rename(sourcePath, fullPath);
        } catch {
          await fs.promises.copyFile(sourcePath, fullPath);
          await fs.promises.unlink(sourcePath).catch(() => undefined);
        }
      }
    } else {
      throw ApiError.badRequest('Uploaded file payload is missing');
    }

    return {
      url: `/uploads/${safeKey}`,
      key: safeKey,
    };
  }

  public async delete(key: string): Promise<void> {
    const { fullPath } = this.resolveSafePath(key);
    try {
      await fs.promises.unlink(fullPath);
    } catch (err) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr.code !== 'ENOENT') {
        logger.warn('Failed to delete local storage object', {
          key,
          error: err,
        });
      }
    }
  }

  public async getSignedUrl(key: string, _expiresIn: number): Promise<string> {
    const { safeKey } = this.resolveSafePath(key);
    return `/uploads/${safeKey}`;
  }
}

export class S3StorageService implements IStorageService {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly region: string;
  private readonly customEndpoint?: string;

  constructor() {
    const isMinio = config.storage.type === 'minio';
    const bucket = config.storage.aws.bucket;
    if (!bucket) {
      throw ApiError.internal(
        'AWS_BUCKET is required when using S3 or MinIO storage',
      );
    }

    const accessKeyId = isMinio
      ? config.storage.minio.accessKey
      : config.storage.aws.accessKeyId;
    const secretAccessKey = isMinio
      ? config.storage.minio.secretKey
      : config.storage.aws.secretAccessKey;

    if (!accessKeyId || !secretAccessKey) {
      throw ApiError.internal(
        'Object storage credentials are not configured',
      );
    }

    this.bucket = bucket;
    this.region = config.storage.aws.region;

    if (isMinio && config.storage.minio.endpoint) {
      const port = config.storage.minio.port ?? 9000;
      const endpointHost = config.storage.minio.endpoint.startsWith('http')
        ? config.storage.minio.endpoint
        : `http://${config.storage.minio.endpoint}:${port}`;
      this.customEndpoint = endpointHost;

      this.client = new S3Client({
        region: this.region,
        endpoint: endpointHost,
        forcePathStyle: true,
        credentials: { accessKeyId, secretAccessKey },
      });
    } else {
      this.client = new S3Client({
        region: this.region,
        credentials: { accessKeyId, secretAccessKey },
      });
    }
  }

  public async upload(
    file: Express.Multer.File,
    targetPath: string,
  ): Promise<{ url: string; key: string }> {
    const safeKey = sanitizeStorageKey(targetPath);
    const body = await readFileBytes(file);

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
        Body: body,
        ContentType: file.mimetype,
        ContentLength: file.size,
      }),
    );

    const url = this.customEndpoint
      ? `${this.customEndpoint}/${this.bucket}/${safeKey}`
      : `https://${this.bucket}.s3.${this.region}.amazonaws.com/${safeKey}`;

    return { url, key: safeKey };
  }

  public async delete(key: string): Promise<void> {
    const safeKey = sanitizeStorageKey(key);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
      }),
    );
  }

  public async getSignedUrl(key: string, expiresIn: number): Promise<string> {
    const safeKey = sanitizeStorageKey(key);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: safeKey,
    });
    return awsGetSignedUrl(this.client, command, { expiresIn });
  }
}

let cachedStorageService: IStorageService | null = null;

export function getStorageService(): IStorageService {
  if (!cachedStorageService) {
    cachedStorageService =
      config.storage.type === 'local'
        ? new LocalStorageService()
        : new S3StorageService();
  }
  return cachedStorageService;
}

export default getStorageService;
