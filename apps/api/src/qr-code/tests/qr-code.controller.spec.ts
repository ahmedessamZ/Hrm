import { QrCodeController } from '../qr-code.controller';

describe('QrCodeController', () => {
  let svc: { generate: jest.Mock; findAll: jest.Mock; findById: jest.Mock; deactivate: jest.Mock };
  let ctrl: QrCodeController;

  beforeEach(() => {
    svc = {
      generate: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
      deactivate: jest.fn(),
    };
    ctrl = new QrCodeController(svc as any);
  });

  it('is defined', () => {
    expect(ctrl).toBeDefined();
  });

  describe('generate', () => {
    it('delegates to service.generate and returns message+data', async () => {
      const dto = { expires_in_hours: 8 };
      const resource = { id: 'qr-1', code: 'abc', is_active: true };
      svc.generate.mockResolvedValue(resource);

      const result = await ctrl.generate('admin-1', dto as any);

      expect(svc.generate).toHaveBeenCalledWith('admin-1', dto);
      expect(result).toEqual({ messageKey: 'qr_code.generated', data: resource });
    });
  });

  describe('findAll', () => {
    it('delegates to service.findAll and spreads data+meta', async () => {
      const query = { page: 1, limit: 15, sort_by: 'created_at', sort_order: 'desc' } as any;
      const data = [{ id: 'qr-1' }];
      const meta = { page: 1, limit: 15, total: 1, totalPages: 1 };
      svc.findAll.mockResolvedValue({ data, meta });

      const result = await ctrl.findAll(query);

      expect(svc.findAll).toHaveBeenCalledWith(query);
      expect(result).toEqual({ messageKey: 'qr_code.list_retrieved', data, meta });
    });
  });

  describe('findOne', () => {
    it('delegates to service.findById with id', async () => {
      const resource = { id: 'qr-1' };
      svc.findById.mockResolvedValue(resource);

      const result = await ctrl.findOne('qr-1');

      expect(svc.findById).toHaveBeenCalledWith('qr-1');
      expect(result).toEqual({ messageKey: 'qr_code.retrieved', data: resource });
    });
  });

  describe('deactivate', () => {
    it('delegates to service.deactivate with id', async () => {
      const resource = { id: 'qr-1', is_active: false };
      svc.deactivate.mockResolvedValue(resource);

      const result = await ctrl.deactivate('qr-1');

      expect(svc.deactivate).toHaveBeenCalledWith('qr-1');
      expect(result).toEqual({ messageKey: 'qr_code.deactivated', data: resource });
    });
  });
});
