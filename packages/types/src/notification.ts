export interface NotificationResource {
  id: string;
  title: string;
  body: string;
  type: 'announcement' | 'reminder' | 'alert' | 'system';
  target_type: 'all' | 'department' | 'position' | 'individual';
  target_ids: string[];
  recipients_count: number;
  sent_by: {
    id: string;
    name: string;
  };
  data?: Record<string, string>;
  read_count?: number;
  unread_count?: number;
  created_at: string;
  updated_at: string;
}

export interface NotificationReadResource {
  id: string;
  notification: {
    id: string;
    title: string;
    body: string;
    type: 'announcement' | 'reminder' | 'alert' | 'system';
    data?: Record<string, string>;
  };
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface UnreadCountResponse {
  unread_count: number;
}
