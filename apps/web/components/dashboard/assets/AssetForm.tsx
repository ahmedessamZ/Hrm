'use client';

import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { CreateAssetSchema, UpdateAssetSchema } from '@hrm/dto';
import type {
  CreateAssetDto,
  UpdateAssetDto,
} from '@hrm/dto';
import type { AssetCondition, AdminAssetResource } from '@hrm/types';
import { cn } from '@/lib/utils';

type CreateMode = {
  mode: 'create';
  onSubmit: (data: CreateAssetDto) => void;
  isLoading?: boolean;
};
type EditMode = {
  mode: 'edit';
  defaultValues: AdminAssetResource;
  onSubmit: (data: UpdateAssetDto) => void;
  isLoading?: boolean;
};
type AssetFormProps = CreateMode | EditMode;

const CONDITIONS: AssetCondition[] = ['excellent', 'good', 'fair', 'poor'];

function nullableNumber(v: string): number | null {
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function emptyToNull<T>(v: T | ''): T | null {
  return v === '' ? null : (v as T);
}

export function AssetForm(props: AssetFormProps) {
  const t = useTranslations('assets');
  const tf = useTranslations('assets.form');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const isEdit = props.mode === 'edit';

  const schema = isEdit ? UpdateAssetSchema : CreateAssetSchema;

  type FormValues = CreateAssetDto | UpdateAssetDto;

  const initialValues: Partial<FormValues> = isEdit
    ? {
        name: props.defaultValues.name,
        description: props.defaultValues.description,
        serial_number: props.defaultValues.serial_number,
        category: props.defaultValues.category,
        brand: props.defaultValues.brand,
        model: props.defaultValues.model,
        location: props.defaultValues.location,
        warranty_months: props.defaultValues.warranty_months,
        condition: props.defaultValues.condition,
        purchase_date: props.defaultValues.purchase_date,
        purchase_cost: props.defaultValues.purchase_cost,
        warranty_expires_at: props.defaultValues.warranty_expires_at,
      }
    : { condition: 'good' as const };

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    // The discriminated union schemas can't be precisely inferred — cast required.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema as any) as Resolver<FormValues>,
    mode: 'onBlur',
    defaultValues: initialValues,
  });

  const condition = watch('condition');

  const onSubmit = (raw: FormValues) => {
    // Ensure empty strings become null for optional date / text fields.
    const cleaned = {
      ...raw,
      description: emptyToNull(raw.description ?? ''),
      brand: emptyToNull(raw.brand ?? ''),
      model: emptyToNull(raw.model ?? ''),
      location: emptyToNull(raw.location ?? ''),
      purchase_date: emptyToNull(raw.purchase_date ?? ''),
      warranty_expires_at: emptyToNull(raw.warranty_expires_at ?? ''),
    };
    props.onSubmit(cleaned as CreateAssetDto & UpdateAssetDto);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label htmlFor="name">{tf('name')}</Label>
              <Input
                id="name"
                {...register('name')}
                aria-invalid={!!errors.name}
              />
              {errors.name && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.name.message as string}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="serial_number">{tf('serialNumber')}</Label>
              <Input
                id="serial_number"
                {...register('serial_number')}
                aria-invalid={!!errors.serial_number}
              />
              {errors.serial_number && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.serial_number.message as string}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="category">{tf('category')}</Label>
              <Input
                id="category"
                {...register('category')}
                aria-invalid={!!errors.category}
              />
              {errors.category && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.category.message as string}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="brand">{tf('brand')}</Label>
              <Input id="brand" {...register('brand')} />
            </div>

            <div>
              <Label htmlFor="model">{tf('model')}</Label>
              <Input id="model" {...register('model')} />
            </div>

            <div>
              <Label htmlFor="location">{tf('location')}</Label>
              <Input id="location" {...register('location')} />
            </div>

            <div>
              <Label htmlFor="condition">{tf('condition')}</Label>
              <Select
                value={condition ?? ''}
                onValueChange={(v) =>
                  setValue('condition', v as AssetCondition, {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger id="condition" aria-invalid={!!errors.condition}>
                  <SelectValue placeholder={tCommon('select')} />
                </SelectTrigger>
                <SelectContent>
                  {CONDITIONS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {t(`condition.${c}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.condition && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.condition.message as string}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="purchase_date">{tf('purchaseDate')}</Label>
              <Input
                id="purchase_date"
                type="date"
                {...register('purchase_date')}
                aria-invalid={!!errors.purchase_date}
              />
              {errors.purchase_date && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.purchase_date.message as string}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="purchase_cost">{tf('purchaseCost')}</Label>
              <Input
                id="purchase_cost"
                type="number"
                min="0"
                step="0.01"
                {...register('purchase_cost', {
                  setValueAs: (v) => nullableNumber(String(v)),
                })}
                aria-invalid={!!errors.purchase_cost}
              />
              {errors.purchase_cost && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.purchase_cost.message as string}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="warranty_months">{tf('warrantyMonths')}</Label>
              <Input
                id="warranty_months"
                type="number"
                min="0"
                step="1"
                {...register('warranty_months', {
                  setValueAs: (v) => nullableNumber(String(v)),
                })}
              />
            </div>

            <div>
              <Label htmlFor="warranty_expires_at">{tf('warrantyExpiry')}</Label>
              <Input
                id="warranty_expires_at"
                type="date"
                {...register('warranty_expires_at')}
                aria-invalid={!!errors.warranty_expires_at}
              />
              {errors.warranty_expires_at && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.warranty_expires_at.message as string}
                </p>
              )}
            </div>

            <div className="md:col-span-2">
              <Label htmlFor="description">{tf('description')}</Label>
              <Textarea
                id="description"
                rows={3}
                {...register('description')}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sticky bottom action bar on mobile */}
      <div
        className={cn(
          'flex justify-end gap-2',
          'sticky bottom-0 -mx-4 border-t bg-background p-4 md:static md:mx-0 md:border-0 md:p-0',
        )}
      >
        <Button
          type="button"
          variant="outline"
          onClick={() => router.back()}
          disabled={props.isLoading}
        >
          {tCommon('cancel')}
        </Button>
        <Button type="submit" disabled={props.isLoading}>
          {props.isLoading ? (
            <LoadingSpinner size="sm" />
          ) : isEdit ? (
            tCommon('save')
          ) : (
            t('add')
          )}
        </Button>
      </div>
    </form>
  );
}
