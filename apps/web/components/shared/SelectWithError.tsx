'use client';

import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface SelectWithErrorProps {
  onRetry: () => void;
  isLoading: boolean;
  isError: boolean;
  loadingText: string;
  errorRetryText: string;
  children: React.ReactNode;
}

export function SelectWithError({
  onRetry,
  isLoading,
  isError,
  loadingText,
  errorRetryText,
  children,
}: SelectWithErrorProps) {
  if (isLoading) {
    return <span className="text-sm text-muted-foreground">{loadingText}</span>;
  }
  if (isError) {
    return (
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 text-destructive" aria-hidden="true" />
        <Button
          variant="link"
          size="sm"
          className="h-auto p-0 text-destructive"
          onClick={onRetry}
          type="button"
        >
          <RefreshCw className="me-1 h-3 w-3" aria-hidden="true" />
          {errorRetryText}
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}
