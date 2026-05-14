import type { DeviceTokenResource } from '@hrm/types';

interface DeviceTokenRow {
  id: string;
  platform: string;
  createdAt: Date;
}

export function serializeDeviceToken(row: DeviceTokenRow): DeviceTokenResource {
  return {
    id: row.id,
    platform: row.platform as DeviceTokenResource['platform'],
    created_at: row.createdAt.toISOString(),
  };
}
