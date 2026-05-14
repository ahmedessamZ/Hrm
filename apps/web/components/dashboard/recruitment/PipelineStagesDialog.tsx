'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { GripVertical, Pencil, Trash2 } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import {
  useStages,
  useCreateStage,
  useUpdateStage,
  useDeleteStage,
} from '@/lib/hooks/dashboard/useRecruitment';
import type { JobStageResource } from '@hrm/types';

interface PipelineStagesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function SortableStageRow({
  stage,
  onEdit,
  onDelete,
}: {
  stage: JobStageResource;
  onEdit: (s: JobStageResource) => void;
  onDelete: (s: JobStageResource) => void;
}) {
  const t = useTranslations('recruitment');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stage.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50"
    >
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing"
        aria-label={t('stages.drag_hint')}
        tabIndex={-1}
      >
        <GripVertical className="h-4 w-4" aria-hidden="true" />
      </button>
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {stage.color && (
          <span
            className="h-2.5 w-2.5 rounded-full shrink-0 bg-[var(--stage-color)]"
            style={{ '--stage-color': stage.color } as React.CSSProperties}
          />
        )}
        <span className="text-sm font-medium truncate">{stage.name}</span>
        {stage.is_default && (
          <Badge variant="secondary" className="text-xs shrink-0">
            {t('stages.default_badge')}
          </Badge>
        )}
        <span className="ms-auto text-xs text-muted-foreground shrink-0">
          {t('stages.applications_count', { count: stage.applications_count })}
        </span>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={() => onEdit(stage)}
          aria-label={t('stages.edit_aria')}
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 text-destructive hover:text-destructive"
          onClick={() => onDelete(stage)}
          disabled={stage.applications_count > 0}
          aria-label={t('stages.delete_aria')}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function PipelineStagesDialog({ open, onOpenChange }: PipelineStagesDialogProps) {
  const t = useTranslations('recruitment');
  const { data: stages } = useStages();
  const createStage = useCreateStage();
  const updateStage = useUpdateStage();
  const deleteStage = useDeleteStage();

  const [localStages, setLocalStages] = useState<JobStageResource[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');
  const [editSendEmail, setEditSendEmail] = useState(false);
  const [editEmailSubject, setEditEmailSubject] = useState('');
  const [editEmailBody, setEditEmailBody] = useState('');
  const [addName, setAddName] = useState('');
  const [addColor, setAddColor] = useState('');
  const [addSendEmail, setAddSendEmail] = useState(false);
  const [addEmailSubject, setAddEmailSubject] = useState('');
  const [addEmailBody, setAddEmailBody] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<JobStageResource | null>(null);

  useEffect(() => {
    if (!stages) return;
    setLocalStages([...stages].sort((a, b) => a.order - b.order));
  }, [stages]);

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = localStages.findIndex((s) => s.id === active.id);
    const newIndex = localStages.findIndex((s) => s.id === over.id);
    const reordered = arrayMove(localStages, oldIndex, newIndex).map((s, i) => ({
      ...s,
      order: i + 1,
    }));

    const original = localStages;
    setLocalStages(reordered);

    // Fire individual PUTs only for stages whose order actually changed.
    // Compare by stage ID — the previous index-based comparison broke when
    // arrayMove shifted stages, causing reorders to silently no-op.
    const originalOrderById = new Map(original.map((s) => [s.id, s.order]));
    const updates = reordered
      .filter((s) => s.order !== originalOrderById.get(s.id))
      .map((s) => updateStage.mutateAsync({ id: s.id, payload: { order: s.order } }));

    try {
      await Promise.all(updates);
    } catch {
      setLocalStages(original);
    }
  }

  function startEdit(stage: JobStageResource) {
    setEditingId(stage.id);
    setEditName(stage.name);
    setEditColor(stage.color ?? '');
    setEditSendEmail(stage.send_email);
    setEditEmailSubject(stage.email_subject ?? '');
    setEditEmailBody(stage.email_body ?? '');
  }

  function handleUpdate() {
    if (!editingId || !editName.trim()) return;
    updateStage.mutate(
      {
        id: editingId,
        payload: {
          name: editName.trim(),
          color: editColor || undefined,
          send_email: editSendEmail,
          email_subject: editSendEmail ? (editEmailSubject || undefined) : undefined,
          email_body: editSendEmail ? (editEmailBody || undefined) : undefined,
        },
      },
      { onSuccess: () => setEditingId(null) }
    );
  }

  function handleAdd() {
    if (!addName.trim()) return;
    const maxOrder = localStages.reduce((max, s) => Math.max(max, s.order), 0);
    createStage.mutate(
      {
        name: addName.trim(),
        order: maxOrder + 1,
        color: addColor || undefined,
        send_email: addSendEmail,
        email_subject: addSendEmail ? (addEmailSubject || undefined) : undefined,
        email_body: addSendEmail ? (addEmailBody || undefined) : undefined,
      },
      { onSuccess: () => { setAddName(''); setAddColor(''); setAddSendEmail(false); setAddEmailSubject(''); setAddEmailBody(''); } }
    );
  }

  function handleDelete() {
    if (!deleteTarget) return;
    deleteStage.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('stages.title')}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t('stages.description')}</p>

          <div className="max-h-80 overflow-y-auto">
            {localStages.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                {t('stages.no_stages')}
              </p>
            ) : (
              <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={localStages.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                  {localStages.map((stage) =>
                    editingId === stage.id ? (
                      <div key={stage.id} className="space-y-2 rounded-md border p-3 mb-1">
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder={t('stages.form.name_placeholder')}
                          autoFocus
                        />
                        <Input
                          value={editColor}
                          onChange={(e) => setEditColor(e.target.value)}
                          placeholder={t('stages.form.color_placeholder')}
                        />
                        <label className="flex items-center gap-2 cursor-pointer text-sm">
                          <input
                            type="checkbox"
                            checked={editSendEmail}
                            onChange={(e) => setEditSendEmail(e.target.checked)}
                            className="h-4 w-4 rounded border-border"
                          />
                          {t('stages.form.send_email')}
                        </label>
                        {editSendEmail && (
                          <div className="space-y-2 ps-6">
                            <Input
                              value={editEmailSubject}
                              onChange={(e) => setEditEmailSubject(e.target.value)}
                              placeholder={t('stages.form.email_subject_placeholder')}
                            />
                            <textarea
                              value={editEmailBody}
                              onChange={(e) => setEditEmailBody(e.target.value)}
                              placeholder={t('stages.form.email_body_placeholder')}
                              rows={3}
                              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                            />
                          </div>
                        )}
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={handleUpdate}
                            disabled={!editName.trim() || updateStage.isPending}
                          >
                            {t('stages.form.submit')}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                          >
                            {t('stages.form.cancel')}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <SortableStageRow
                        key={stage.id}
                        stage={stage}
                        onEdit={startEdit}
                        onDelete={setDeleteTarget}
                      />
                    )
                  )}
                </SortableContext>
              </DndContext>
            )}
          </div>

          <Separator />

          {/* Add stage form */}
          <div className="space-y-2">
            <Label>{t('stages.add')}</Label>
            <Input
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              placeholder={t('stages.form.name_placeholder')}
            />
            <Input
              value={addColor}
              onChange={(e) => setAddColor(e.target.value)}
              placeholder={t('stages.form.color_placeholder')}
            />
            <label className="flex items-center gap-2 cursor-pointer text-sm">
              <input
                type="checkbox"
                checked={addSendEmail}
                onChange={(e) => setAddSendEmail(e.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              {t('stages.form.send_email')}
            </label>
            {addSendEmail && (
              <div className="space-y-2 ps-6">
                <Input
                  value={addEmailSubject}
                  onChange={(e) => setAddEmailSubject(e.target.value)}
                  placeholder={t('stages.form.email_subject_placeholder')}
                />
                <textarea
                  value={addEmailBody}
                  onChange={(e) => setAddEmailBody(e.target.value)}
                  placeholder={t('stages.form.email_body_placeholder')}
                  rows={3}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                />
              </div>
            )}
            <Button
              size="sm"
              onClick={handleAdd}
              disabled={!addName.trim() || createStage.isPending}
            >
              {t('stages.form.submit')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {deleteTarget && (
        <ConfirmDialog
          open
          onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
          title={t('stages.delete_title')}
          description={t('stages.delete_description', { name: deleteTarget.name })}
          variant="destructive"
          onConfirm={handleDelete}
          isLoading={deleteStage.isPending}
        />
      )}
    </>
  );
}
