'use client';

import { useRef, useEffect, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { useAddApplicationNote } from '@/lib/hooks/dashboard/useRecruitment';
import { formatDateTime } from '@/lib/date';
import type { ApplicationNoteResource } from '@hrm/types';

interface NotesTimelineProps {
  notes: ApplicationNoteResource[];
  applicationId: string;
}

export function NotesTimeline({ notes, applicationId }: NotesTimelineProps) {
  const t = useTranslations('recruitment');
  const locale = useLocale();
  const addNote = useAddApplicationNote();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [noteText, setNoteText] = useState('');
  const [localNotes, setLocalNotes] = useState(notes);

  // Sync prop changes
  useEffect(() => {
    setLocalNotes(notes);
  }, [notes]);

  function scrollToBottom() {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim()) return;
    const text = noteText;
    setNoteText('');
    addNote.mutate(
      { id: applicationId, payload: { note: text, is_internal: true } },
      {
        onSuccess: (newNote) => {
          setLocalNotes((prev) => [...prev, newNote]);
          setTimeout(scrollToBottom, 100);
        },
        onError: () => {
          setNoteText(text);
        },
      }
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="font-medium">{t('notes.title')}</h3>

      {localNotes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('notes.no_notes')}</p>
      ) : (
        <div className="space-y-4">
          {localNotes.map((note, i) => (
            <div key={note.id}>
              {i > 0 && <Separator className="mb-4" />}
              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium">{note.admin.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(note.created_at, locale)}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{note.note}</p>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      )}

      {/* Add Note Form */}
      <form onSubmit={handleSubmit} className="space-y-2 pt-2">
        <Textarea
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder={t('notes.add_placeholder')}
          rows={3}
          disabled={addNote.isPending}
        />
        <Button
          type="submit"
          size="sm"
          disabled={!noteText.trim() || addNote.isPending}
        >
          {addNote.isPending ? t('notes.submitting') : t('notes.submit')}
        </Button>
      </form>
    </div>
  );
}
