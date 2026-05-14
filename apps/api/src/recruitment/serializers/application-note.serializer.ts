import { Prisma } from '@prisma/client';

type NoteWithAdmin = Prisma.JobApplicationNoteGetPayload<{
  include: { admin: true };
}>;

export function serializeNote(note: NoteWithAdmin) {
  return {
    id: note.id,
    note: note.note,
    is_internal: note.isInternal,
    admin: { id: note.admin.id, name: note.admin.name },
    created_at: note.createdAt,
  };
}
