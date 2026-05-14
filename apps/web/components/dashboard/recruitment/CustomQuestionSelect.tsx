'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useCustomQuestions } from '@/lib/hooks/dashboard/useRecruitment';
import { useTranslations as useCommonT } from 'next-intl';

interface CustomQuestionSelectProps {
  value: string[];
  onChange: (ids: string[]) => void;
}

export function CustomQuestionSelect({ value, onChange }: CustomQuestionSelectProps) {
  const t = useTranslations('recruitment');
  const tc = useCommonT('common');
  const [open, setOpen] = useState(false);
  const { data: questions = [] } = useCustomQuestions();

  const selectedQuestions = questions.filter((q) => value.includes(q.id));

  function toggle(id: string) {
    if (value.includes(id)) {
      onChange(value.filter((v) => v !== id));
    } else {
      onChange([...value, id]);
    }
  }

  function remove(id: string) {
    onChange(value.filter((v) => v !== id));
  }

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          className={cn(
            'flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring',
            questions.length === 0 && 'cursor-not-allowed opacity-50'
          )}
          disabled={questions.length === 0}
        >
          <span className="text-muted-foreground truncate">
            {questions.length === 0
              ? t('form.fields.no_questions')
              : t('form.fields.custom_questions_placeholder')}
          </span>
          <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent className="w-80 p-0" align="start">
          <Command>
            <CommandInput placeholder={tc('search')} />
            <CommandList>
              <CommandEmpty>{tc('no_results')}</CommandEmpty>
              <CommandGroup>
                {questions.map((q) => (
                  <CommandItem
                    key={q.id}
                    value={q.question_text}
                    onSelect={() => toggle(q.id)}
                  >
                    <Check
                      className={cn(
                        'me-2 h-4 w-4 shrink-0',
                        value.includes(q.id) ? 'opacity-100' : 'opacity-0'
                      )}
                      aria-hidden="true"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="truncate">{q.question_text}</span>
                      <span className="text-xs text-muted-foreground">
                        {t(`questions.types.${q.question_type}`)}
                        {q.is_required && ` · ${t('questions.required_badge')}`}
                      </span>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {/* Selected question badges */}
      {selectedQuestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedQuestions.map((q) => (
            <Badge key={q.id} variant="secondary" className="pe-1 gap-1">
              <span className="max-w-48 truncate">{q.question_text}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-4 w-4 shrink-0 hover:bg-transparent"
                onClick={() => remove(q.id)}
                aria-label={`Remove ${q.question_text}`}
              >
                <X className="h-3 w-3" />
              </Button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
