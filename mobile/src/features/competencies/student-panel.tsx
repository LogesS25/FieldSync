import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Text, View } from 'react-native';
import { z } from 'zod';

import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DateInput } from '@/components/ui/date-input';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { LabeledInput } from '@/components/ui/labeled-input';
import { LoadingState } from '@/components/ui/loading-state';
import { PillSelect } from '@/components/ui/pill-select';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionTitle } from '@/components/ui/section-title';
import { ApiError } from '@/lib/api-client';
import * as competencies from '@/services/competencies';
import * as practicums from '@/services/practicums';
import type { ReviewDecision } from '@/types/fieldwork';

const tone: Record<ReviewDecision, BadgeTone> = { pending: 'warning', approved: 'success', rejected: 'danger' };
const schema = z.object({
  competencyId: z.string().min(1, 'Select a competency'),
  demonstratedOn: z.iso.date('Select a valid fieldwork date'),
  evidence: z.string().max(4000),
});
type FormValues = z.infer<typeof schema>;

export function StudentCompetenciesPanel() {
  const catalog = useQuery({ queryKey: competencies.CATALOG_KEY, queryFn: competencies.listCatalog });
  const history = useQuery({ queryKey: competencies.DEMONSTRATIONS_KEY, queryFn: competencies.listDemonstrations });
  const practicum = useQuery({
    queryKey: ['practicums', 'me'],
    queryFn: practicums.getMyPracticum,
    retry: (attempt, error) => !(error instanceof ApiError && error.status === 404) && attempt < 1,
  });
  const noPracticum = practicum.error instanceof ApiError && practicum.error.status === 404;
  return (
    <View className="gap-7 lg:flex-row lg:items-start">
      <View className="min-w-0 lg:flex-1">
        {catalog.isLoading || practicum.isLoading ? <LoadingState /> : catalog.isError || (practicum.isError && !noPracticum) ? (
          <ErrorState onRetry={() => { catalog.refetch(); practicum.refetch(); }} />
        ) : noPracticum ? (
          <EmptyState icon="people-outline" title="Form your practicum team first" description="An active practicum is required to record a demonstration." />
        ) : catalog.data?.length ? (
          <Card>
            <SectionTitle title="Record a demonstration" description="Submit a separate record each time you demonstrate a competency." />
            <DemonstrationForm catalog={catalog.data} />
          </Card>
        ) : (
          <EmptyState icon="ribbon-outline" title="No competencies available" description="Your university’s active competency list will appear here." />
        )}
      </View>
      <View className="min-w-0 lg:flex-[1.2]">
        <SectionTitle title="Your demonstrations" />
        {history.isLoading ? <LoadingState /> : history.isError ? (
          <ErrorState onRetry={() => history.refetch()} />
        ) : history.data?.length ? (
          <View className="gap-3">
            {history.data.map((record) => <DemonstrationCard key={`${record.id}-${record.revision}`} record={record} />)}
          </View>
        ) : <EmptyState icon="clipboard-outline" title="No demonstrations yet" />}
      </View>
    </View>
  );
}

function DemonstrationForm({ catalog = [], existing, onCancel }: {
  catalog?: competencies.Competency[];
  existing?: competencies.Demonstration;
  onCancel?: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      competencyId: existing?.competencyId ?? '', demonstratedOn: existing?.demonstratedOn ?? '', evidence: existing?.evidence ?? '',
    },
  });
  const competencyId = useWatch({ control: form.control, name: 'competencyId' });
  const description = catalog.find((item) => item.id === competencyId)?.description;
  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const evidence = { demonstratedOn: values.demonstratedOn, evidence: values.evidence.trim() };
      return existing ? competencies.resubmit(existing.id, existing.revision, evidence) : competencies.submit(values.competencyId, evidence);
    },
    onSuccess: async () => {
      if (!existing) form.reset();
      await queryClient.invalidateQueries({ queryKey: competencies.DEMONSTRATIONS_KEY });
    },
  });

  return (
    <View>
      {!existing ? (
        <FormField label="Competency" hint={description} error={form.formState.errors.competencyId?.message}>
          <Controller control={form.control} name="competencyId" render={({ field }) => (
            <PillSelect options={catalog.map((item) => ({ value: item.id, label: item.name }))}
              value={field.value} onChange={field.onChange} />
          )} />
        </FormField>
      ) : null}
      <Controller control={form.control} name="demonstratedOn" render={({ field }) => (
        <DateInput label="Fieldwork date" value={field.value} onChange={field.onChange} error={form.formState.errors.demonstratedOn?.message} />
      )} />
      <Controller control={form.control} name="evidence" render={({ field }) => (
        <LabeledInput label="Evidence notes (optional)" value={field.value} onBlur={field.onBlur} onChangeText={field.onChange}
          editable={!mutation.isPending} maxLength={4000} multiline error={form.formState.errors.evidence?.message} />
      )} />
      {mutation.isError ? (
        <Text accessibilityRole="alert" className="mb-3 text-sm text-rose-700">
          {mutation.error instanceof ApiError ? mutation.error.message : 'Could not save this demonstration. Try again.'}
        </Text>
      ) : null}
      <PrimaryButton label={existing ? 'Resubmit demonstration' : 'Submit demonstration'}
        onPress={form.handleSubmit((values) => mutation.mutate(values))} loading={mutation.isPending} />
      {onCancel ? (
        <View className="mt-2"><PrimaryButton label="Cancel" variant="outline" onPress={onCancel} disabled={mutation.isPending} /></View>
      ) : null}
    </View>
  );
}

function DemonstrationCard({ record }: { record: competencies.Demonstration }) {
  const [correcting, setCorrecting] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const rejected = record.agencyStatus === 'rejected' || record.facultyStatus === 'rejected';
  const history = useQuery({
    queryKey: ['competencies', record.id, 'history', record.revision],
    queryFn: () => competencies.listRejections(record.id),
    enabled: showHistory,
  });
  return (
    <Card>
      <Text className="text-base font-semibold text-slate-900">{record.competencyName}</Text>
      <Text className="mt-1 text-sm text-slate-600">{record.demonstratedOn}</Text>
      {record.evidence ? <Text className="mt-2 text-sm leading-5 text-slate-800">{record.evidence}</Text> : null}
      <View className="mt-3 flex-row flex-wrap gap-2">
        <Badge label={`Agency: ${record.agencyStatus}`} tone={tone[record.agencyStatus]} />
        <Badge label={`Faculty: ${record.facultyStatus}`} tone={tone[record.facultyStatus]} />
      </View>
      {rejected ? (
        <View className="mt-3 gap-3">
          <Text className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{record.rejectionComment}</Text>
          {correcting ? <DemonstrationForm existing={record} onCancel={() => setCorrecting(false)} /> : (
            <PrimaryButton label="Correct demonstration" variant="outline" onPress={() => setCorrecting(true)} />
          )}
        </View>
      ) : null}
      {record.revision > 1 ? (
        <View className="mt-3 gap-3">
          <PrimaryButton label={showHistory ? 'Hide correction history' : 'Show correction history'}
            variant="neutral" onPress={() => setShowHistory(!showHistory)} />
          {showHistory && history.isLoading ? <LoadingState compact /> : null}
          {showHistory && history.isError ? <ErrorState onRetry={() => history.refetch()} /> : null}
          {showHistory ? history.data?.map((item) => (
            <View className="rounded-xl bg-canvas p-3" key={item.revision}>
              <Text className="text-sm font-semibold">Revision {item.revision} · {item.demonstratedOn}</Text>
              {item.evidence ? <Text className="mt-1 text-sm text-slate-700">{item.evidence}</Text> : null}
              <Text className="mt-1 text-sm text-rose-700">{item.comment}</Text>
            </View>
          )) : null}
        </View>
      ) : null}
    </Card>
  );
}
