// M04 — File resource type (storage abstraction)

export interface FileResource {
  id: string;
  url: string;
  original_name: string;
  mime_type: string;
  size: number;
}
