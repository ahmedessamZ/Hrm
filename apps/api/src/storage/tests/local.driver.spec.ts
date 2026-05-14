import { LocalStorageDriver } from '../drivers/local.driver';
import * as fs from 'fs/promises';

jest.mock('fs/promises');
jest.mock('uuid', () => ({ v4: () => 'test-uuid' }));

describe('LocalStorageDriver', () => {
  let driver: LocalStorageDriver;
  const mockFs = fs as jest.Mocked<typeof fs>;

  beforeEach(() => {
    driver = new LocalStorageDriver('./uploads', 'http://localhost:3001');
    jest.clearAllMocks();
  });

  describe('put', () => {
    it('should write buffer to disk and return path', async () => {
      mockFs.mkdir.mockResolvedValue(undefined);
      mockFs.writeFile.mockResolvedValue(undefined);

      const result = await driver.put(Buffer.from('fake-image'), {
        mime: 'image/jpeg',
        collection: 'avatars',
        originalName: 'photo.jpg',
      });

      expect(result.disk).toBe('local');
      expect(result.path).toBe('avatars/test-uuid.jpg');
      expect(mockFs.mkdir).toHaveBeenCalled();
      expect(mockFs.writeFile).toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should unlink the file', async () => {
      mockFs.unlink.mockResolvedValue(undefined);
      await driver.remove('local', 'avatars/test-uuid.jpg');
      expect(mockFs.unlink).toHaveBeenCalled();
    });

    it('should not throw if file does not exist', async () => {
      mockFs.unlink.mockRejectedValue(new Error('ENOENT'));
      await expect(driver.remove('local', 'missing.jpg')).resolves.toBeUndefined();
    });
  });

  describe('url', () => {
    it('should construct URL from appUrl and path', () => {
      const url = driver.url('local', 'avatars/test-uuid.jpg');
      expect(url).toBe('http://localhost:3001/uploads/avatars/test-uuid.jpg');
    });
  });
});
