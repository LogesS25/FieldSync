import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { LabeledInput } from '@/components/ui/labeled-input';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { PillSelect } from '@/components/ui/pill-select';
import { PrimaryButton } from '@/components/ui/primary-button';
import { ScreenContainer } from '@/components/ui/screen-container';
import { SectionTitle } from '@/components/ui/section-title';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { ApiError } from '@/lib/api-client';
import * as evaluations from '@/services/evaluations';
import * as practicums from '@/services/practicums';
import { useAuthStore } from '@/stores/auth-store';

const stages: { value: evaluations.EvaluationStage; label: string }[] = [
  { value: 'interim', label: 'Interim evaluation' },
  { value: 'final', label: 'Final evaluation' },
];

const unavailable = {
  missing_policy: 'The university has yet to configure its timing and scoring policy.',
  missing_competencies: 'The university has yet to add active competencies for assessment.',
  awaiting_report: 'Final assessment opens after the student submits the consolidated report.',
  scheduled: 'Interim assessment has a university-configured opening date.',
  closed: 'This practicum is closed for assessment.',
};

function format(value: number) {
  return value.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

export function EvaluationScreen({ supervisor = false }: { supervisor?: boolean }) {
  const [stage, setStage] = useState<evaluations.EvaluationStage>('interim');
  const [studentId, setStudentId] = useState('');
  const role = useAuthStore((s) => s.user?.role);
  const students = useQuery({ queryKey: ['students'], queryFn: practicums.listMyStudents, enabled: supervisor });
  const selected = students.data?.find((student) => student.practicumId === studentId);
  const scope = selected?.practicumId ?? 'me';
  const queryKey = ['evaluations', scope, stage] as const;
  const evaluation = useQuery({
    queryKey,
    queryFn: () => selected ? evaluations.getAssignedEvaluation(selected.practicumId, stage) : evaluations.getMyEvaluation(stage),
    retry: (attempt, error) => !(error instanceof ApiError && error.status === 404) && attempt < 1,
    enabled: !supervisor || Boolean(selected),
  });

  return (
    <ScreenContainer scroll>
      <PageHeader icon="clipboard-outline" title="Evaluations" description="Interim and final competency assessments from your practicum supervisors." />
      {supervisor ? (
        <Card className="mb-5">
          <FormField label="Student">
            {students.isLoading ? <LoadingState compact /> : students.isError ? (
              <ErrorState onRetry={() => students.refetch()} />
            ) : students.data?.length ? (
              <PillSelect options={students.data.map((student) => ({ value: student.practicumId, label: student.studentName }))}
                value={studentId} onChange={setStudentId} />
            ) : <Text className="text-sm text-slate-600">No students are assigned to you.</Text>}
          </FormField>
        </Card>
      ) : null}
      <SegmentedTabs options={stages} value={stage} onChange={setStage} label="Evaluation stage" />
      {supervisor && !selected ? <EmptyState icon="people-outline" title="Choose a student" /> : evaluation.isLoading ? <LoadingState /> :
        evaluation.isError ? (
          evaluation.error instanceof ApiError && evaluation.error.status === 404 ? (
            <EmptyState icon="clipboard-outline" title="No active practicum evaluation" />
          ) : <ErrorState onRetry={() => evaluation.refetch()} />
        ) : evaluation.data ? (
          <EvaluationResults key={`${scope}-${stage}`} stage={stage} evaluation={evaluation.data}
            supervisorRole={supervisor ? role : undefined} practicumId={selected?.practicumId} queryKey={queryKey} />
        ) : null}
    </ScreenContainer>
  );
}

function EvaluationResults({ stage, evaluation, supervisorRole, practicumId, queryKey }: {
  stage: evaluations.EvaluationStage;
  evaluation: evaluations.Evaluation;
  supervisorRole?: string;
  practicumId?: string;
  queryKey: readonly string[];
}) {
  const [editing, setEditing] = useState('');
  const complete = evaluation.criteria.filter((criterion) => criterion.combinedScore !== null).length;
  const available = evaluation.availability === 'open';
  return (
    <View className="max-w-[840px] gap-4">
      {evaluation.availability !== 'open' ? (
        <EmptyState icon="time-outline" title={evaluation.availability === 'closed' ? 'Assessment closed' : 'Assessment isn’t open yet'}
          description={evaluation.availability === 'scheduled' && evaluation.opensOn ? `Opens ${evaluation.opensOn}` : unavailable[evaluation.availability]} />
      ) : null}
      {evaluation.minimumScore !== null && evaluation.maximumScore !== null ? (
        <Card>
          <SectionTitle title="Scoring" description={`Scale ${format(evaluation.minimumScore)}–${format(evaluation.maximumScore)}. ${complete} of ${evaluation.criteria.length} competencies assessed by both supervisors.`} />
          <View className="flex-row flex-wrap gap-2">
            <Badge tone="info" label={`Agency weight: ${format(evaluation.agencyWeight ?? 0)}%`} />
            <Badge tone="info" label={`Faculty weight: ${format(evaluation.facultyWeight ?? 0)}%`} />
          </View>
        </Card>
      ) : null}
      {evaluation.criteria.map((criterion) => {
        const ownMark = supervisorRole === 'agency_supervisor' ? criterion.agency : criterion.faculty;
        return (
          <Card key={criterion.id}>
            <SectionTitle title={criterion.name} />
            <View className="mb-3 gap-2 sm:flex-row">
              <MarkView label="Agency supervisor" mark={criterion.agency} />
              <MarkView label="Faculty supervisor" mark={criterion.faculty} />
            </View>
            {criterion.combinedScore !== null ? (
              <Badge tone="success" label={`Combined score: ${format(criterion.combinedScore)}`} />
            ) : <Text className="text-sm text-slate-600">Combined score appears after both supervisors submit.</Text>}
            {available && practicumId && !ownMark ? (
              <View className="mt-4">
                {editing === criterion.id ? (
                  <MarkForm stage={stage} evaluation={evaluation} practicumId={practicumId} competencyId={criterion.id}
                    queryKey={queryKey} onClose={() => setEditing('')} />
                ) : <PrimaryButton label="Assess competency" onPress={() => setEditing(criterion.id)} />}
              </View>
            ) : null}
          </Card>
        );
      })}
    </View>
  );
}

function MarkView({ label, mark }: {
  label: string;
  mark: evaluations.EvaluationCriterion['agency'];
}) {
  return (
    <View className="min-w-0 flex-1 gap-1 rounded-xl bg-canvas p-3">
      <Text className="font-semibold text-slate-900">{label}</Text>
      {mark ? (
        <>
          <Text className="text-sm text-slate-700">Score {format(mark.score)} · Weighted contribution {format(mark.weightedContribution)}</Text>
          <Text className="text-sm text-slate-700">{mark.feedback}</Text>
          {mark.evidenceTypes.length ? <Text className="text-xs text-slate-600">{mark.evidenceTypes.join(' · ')}</Text> : null}
        </>
      ) : <Text className="text-sm text-slate-600">Awaiting assessment</Text>}
    </View>
  );
}

function MarkForm({ stage, evaluation, practicumId, competencyId, queryKey, onClose }: {
  stage: evaluations.EvaluationStage; evaluation: evaluations.Evaluation; practicumId: string;
  competencyId: string; queryKey: readonly string[]; onClose: () => void;
}) {
  const client = useQueryClient();
  const [score, setScore] = useState('');
  const [feedback, setFeedback] = useState('');
  const [evidence, setEvidence] = useState<string[]>([]);
  const scoreValue = Number(score.trim());
  const validScore = Boolean(score.trim()) && Number.isFinite(scoreValue) &&
    scoreValue >= (evaluation.minimumScore ?? Infinity) && scoreValue <= (evaluation.maximumScore ?? -Infinity);
  const mutation = useMutation({
    mutationFn: () => evaluations.recordEvaluationMark(practicumId, stage, {
      competencyId, score: scoreValue, feedback: feedback.trim(), evidenceTypes: evidence,
    }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey });
      onClose();
    },
  });

  return (
    <View>
      <LabeledInput label="Score" value={score} onChangeText={setScore} keyboardType="decimal-pad"
        error={score && !validScore ? 'Enter a number within the configured scale.' : undefined} />
      <LabeledInput label="Narrative feedback" value={feedback} onChangeText={setFeedback} multiline maxLength={4000} />
      {stage === 'final' ? (
        <FormField label="Supporting evidence" hint="Select at least one evidence type.">
          <View className="flex-row flex-wrap gap-2">
            {evaluation.evidenceTypes.map((type) => {
              const checked = evidence.includes(type);
              return (
                <Pressable key={type} accessibilityRole="checkbox" aria-checked={checked} accessibilityState={{ checked }}
                  onPress={() => setEvidence((current) => checked ? current.filter((item) => item !== type) : [...current, type])}
                  className={`min-h-11 justify-center rounded-xl border px-3 py-2 ${checked ? 'border-brand-600 bg-brand-600' : 'border-slate-200 bg-canvas'}`}>
                  <Text className={checked ? 'text-white' : 'text-slate-800'}>{type}</Text>
                </Pressable>
              );
            })}
          </View>
        </FormField>
      ) : null}
      {mutation.isError ? (
        <Text accessibilityRole="alert" className="mb-3 text-sm text-rose-700">
          {mutation.error instanceof ApiError ? mutation.error.message : 'Could not record this assessment. Try again.'}
        </Text>
      ) : null}
      <PrimaryButton label="Submit assessment" loading={mutation.isPending} onPress={() => mutation.mutate()}
        disabled={!validScore || !feedback.trim() || (stage === 'final' && !evidence.length)} />
      <View className="mt-2">
        <PrimaryButton label="Cancel" variant="outline" disabled={mutation.isPending} onPress={onClose} />
      </View>
    </View>
  );
}
