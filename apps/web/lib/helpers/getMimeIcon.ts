import {
  File,
  FileText,
  FileSpreadsheet,
  FileImage,
  FileArchive,
  Presentation,
  type LucideIcon,
} from 'lucide-react';

/**
 * Maps a file MIME type to a lucide-react icon component for grid/list rendering.
 *
 * Falls back to the generic `File` icon for any unmapped type. The set covers
 * the M11 `ALLOWED_FILE_EXTENSIONS` whitelist (pdf, doc/x, xls/x, ppt/x, jpg/png, zip).
 */
export function getMimeIcon(mime: string): LucideIcon {
  if (!mime) return File;
  const m = mime.toLowerCase();
  if (m === 'application/pdf') return FileText;
  if (
    m === 'application/msword' ||
    m === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return FileText;
  }
  if (
    m === 'application/vnd.ms-excel' ||
    m === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return FileSpreadsheet;
  }
  if (
    m === 'application/vnd.ms-powerpoint' ||
    m === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    return Presentation;
  }
  if (m.startsWith('image/')) return FileImage;
  if (m === 'application/zip' || m === 'application/x-zip-compressed') {
    return FileArchive;
  }
  return File;
}
