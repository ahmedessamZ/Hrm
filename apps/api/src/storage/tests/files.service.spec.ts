import { FilesService } from '../files.service';

describe('FilesService', () => {
  let service: FilesService;
  let prisma: Record<string, any>;
  const idGen = { generate: () => 'generated-id' };

  beforeEach(() => {
    prisma = {
      file: {
        create: jest.fn(),
        findUnique: jest.fn(),
        delete: jest.fn(),
      },
    };
    service = new FilesService(prisma as never, idGen as never);
  });

  describe('create', () => {
    it('should create a file record', async () => {
      const data = {
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        disk: 'local',
        path: 'avatars/abc.jpg',
        collection: 'avatars',
      };
      prisma.file.create.mockResolvedValue({ id: 'file-uuid', ...data });

      const result = await service.create(data);
      expect(result.id).toBe('file-uuid');
      expect(prisma.file.create).toHaveBeenCalledWith({ data: { id: 'generated-id', ...data } });
    });
  });

  describe('findById', () => {
    it('should return file when found', async () => {
      prisma.file.findUnique.mockResolvedValue({ id: 'file-uuid' });
      const result = await service.findById('file-uuid');
      expect(result).toEqual({ id: 'file-uuid' });
    });

    it('should return null when not found', async () => {
      prisma.file.findUnique.mockResolvedValue(null);
      const result = await service.findById('missing');
      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete the file record', async () => {
      prisma.file.delete.mockResolvedValue({ id: 'file-uuid' });
      await service.delete('file-uuid');
      expect(prisma.file.delete).toHaveBeenCalledWith({ where: { id: 'file-uuid' } });
    });

    it('should not throw if file already deleted', async () => {
      prisma.file.delete.mockRejectedValue(new Error('Not found'));
      await expect(service.delete('missing')).resolves.toBeUndefined();
    });
  });
});
