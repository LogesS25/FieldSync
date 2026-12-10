import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { Text, View } from 'react-native';

import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DateInput } from '@/components/ui/date-input';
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
import { teamRequestSchema, type TeamRequestFormValues } from '@/features/fieldwork/schemas';
import { AssignmentChangesPanel } from '@/features/team/assignment-changes-panel';
import { ApiError } from '@/lib/api-client';
import * as directoryService from '@/services/directory';
import * as feedbackService from '@/services/feedback';
import * as practicumService from '@/services/practicums';
import * as teamRequestsService from '@/services/teamrequests';
import type { TeamRequest, TeamRequestDecision } from '@/types/fieldwork';
import type { WeeklyFeedback } from '@/types/feedback';

const DECISION_TONE: Record<TeamRequestDecision, BadgeTone> = {
  pending: 'warning',
  accepted: 'success',
  rejected: 'danger',
};

export default function StudentTeam() {
  const queryClient = useQueryClient();

  const requestsQuery = useQuery({
    queryKey: ['team-requests', 'me'],
    queryFn: teamRequestsService.listMyTeamRequests,
  });

  const { data: requests, isLoading: requestsLoading } = requestsQuery;
  const practicum = useQuery({
    queryKey: ['practicums', 'me'],
    queryFn: practicumService.getMyPracticum,
    retry: (attempt, err) => !(err instanceof ApiError && err.status === 404) && attempt < 1,
    staleTime: 0,
  });
  const hasFormedTeam = Boolean(practicum.data);
  const hasNoPracticum = practicum.error instanceof ApiError && practicum.error.status === 404;
  const practicumError = practicum.isError && !hasNoPracticum && !hasFormedTeam;

  const agenciesQuery = useQuery({
    queryKey: ['agencies', 'mine'],
    queryFn: directoryService.listMyAgencies,
    enabled: hasNoPracticum,
  });
  const facultyQuery = useQuery({
    queryKey: ['faculty-supervisors', 'mine'],
    queryFn: teamRequestsService.listMyFacultySupervisors,
    enabled: hasNoPracticum,
  });
  const componentsQuery = useQuery({
    queryKey: ['fieldwork-components', 'mine'],
    queryFn: directoryService.listMyFieldworkComponents,
    enabled: hasNoPracticum,
  });

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<TeamRequestFormValues>({
    resolver: zodResolver(teamRequestSchema),
    defaultValues: {
      agencyId: '',
      facultySupervisorId: '',
      agencySupervisorId: '',
      fieldworkComponentId: '',
      fieldworkDescription: '',
      startDate: '',
    },
  });

  const selectedAgencyId = watch('agencyId');
  const agencySupervisorsQuery = useQuery({
    queryKey: ['agency-supervisors', selectedAgencyId],
    queryFn: () => teamRequestsService.listAgencySupervisors(selectedAgencyId),
    enabled: !!selectedAgencyId,
  });

  const { data: agencies, isLoading: agenciesLoading } = agenciesQuery;
  const { data: facultyList, isLoading: facultyLoading } = facultyQuery;
  const { data: components, isLoading: componentsLoading } = componentsQuery;
  const { data: agencySupervisors, isLoading: agencySupervisorsLoading } = agencySupervisorsQuery;
  const directory = [agenciesQuery, facultyQuery, componentsQuery];
  const directoryError = directory.some((query) => query.isError);

  const mutation = useMutation({
    mutationFn: teamRequestsService.createTeamRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-requests', 'me'] });
    },
  });

  const onSubmit = handleSubmit((values) => mutation.mutate(values));

  return (
    <ScreenContainer scroll>
      <PageHeader
        icon="people-circle-outline"
        title="Your team"
        description={hasFormedTeam ? 'Track your placement and read feedback from your supervisors.'
          : 'Your team forms once your agency and faculty supervisors both accept.'}
      />

      <View className="gap-7 lg:flex-row lg:items-start">
        <View className="min-w-0 lg:flex-[1.15]">
          {requestsLoading || practicum.isLoading ? <LoadingState compact /> : requestsQuery.isError || practicumError ? (
            <ErrorState title="Could not load your team" onRetry={() => {
              requestsQuery.refetch();
              practicum.refetch();
            }} />
          ) : (
            <>
              {requests?.length ? (
                <View className="mb-5 gap-2">
                  <SectionTitle title={hasFormedTeam ? 'Practicum placement' : 'Team requests'} />
                  {requests.map((request) => <TeamRequestCard key={request.id} request={request} />)}
                </View>
              ) : null}
              {hasFormedTeam ? <AssignmentChangesPanel /> : directoryError ? (
                <ErrorState title="Could not load the directory" onRetry={() => directory.forEach((query) => query.refetch())} />
              ) : (
                <Card>
                  <SectionTitle title="Set up your placement" />
                  <FormField label="Agency" error={errors.agencyId?.message}>
                    {agenciesLoading ? (
                      <LoadingState compact />
                    ) : (
                      <Controller
                        control={control}
                        name="agencyId"
                        render={({ field: { onChange, value } }) => (
                          <PillSelect
                            options={(agencies ?? []).map((agency) => ({ value: agency.id, label: agency.name }))}
                            value={value}
                            onChange={(agencyID) => {
                              if (value !== agencyID) setValue('agencySupervisorId', '');
                              onChange(agencyID);
                            }}
                          />
                        )}
                      />
                    )}
                  </FormField>

                  <FormField label="Faculty Supervisor" error={errors.facultySupervisorId?.message}>
                    {facultyLoading ? (
                      <LoadingState compact />
                    ) : (
                      <Controller
                        control={control}
                        name="facultySupervisorId"
                        render={({ field: { onChange, value } }) => (
                          <PillSelect
                            options={(facultyList ?? []).map((faculty) => ({ value: faculty.id, label: faculty.fullName }))}
                            value={value}
                            onChange={onChange}
                          />
                        )}
                      />
                    )}
                  </FormField>

                  <FormField
                    label="Agency Supervisor"
                    error={errors.agencySupervisorId?.message}
                    hint={!selectedAgencyId ? 'Pick an agency first.' : undefined}
                  >
                    {!selectedAgencyId ? null : agencySupervisorsLoading ? (
                      <LoadingState compact />
                    ) : agencySupervisorsQuery.isError ? (
                      <ErrorState title="Could not load agency supervisors" onRetry={() => agencySupervisorsQuery.refetch()} />
                    ) : (
                      <Controller
                        control={control}
                        name="agencySupervisorId"
                        render={({ field: { onChange, value } }) => (
                          <PillSelect
                            options={(agencySupervisors ?? []).map((sup) => ({ value: sup.id, label: sup.fullName }))}
                            value={value}
                            onChange={onChange}
                          />
                        )}
                      />
                    )}
                  </FormField>

                  <FormField label="Fieldwork Component" error={errors.fieldworkComponentId?.message}>
                    {componentsLoading ? (
                      <LoadingState compact />
                    ) : (
                      <Controller
                        control={control}
                        name="fieldworkComponentId"
                        render={({ field: { onChange, value } }) => (
                          <PillSelect
                            options={(components ?? []).map((component) => ({ value: component.id, label: component.name }))}
                            value={value}
                            onChange={onChange}
                          />
                        )}
                      />
                    )}
                  </FormField>

                  <Controller
                    control={control}
                    name="fieldworkDescription"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <LabeledInput
                        label="Fieldwork"
                        placeholder="Describe the fieldwork you'll be doing"
                        multiline
                        numberOfLines={3}
                        onBlur={onBlur}
                        onChangeText={onChange}
                        value={value}
                        error={errors.fieldworkDescription?.message}
                      />
                    )}
                  />

                  <Controller
                    control={control}
                    name="startDate"
                    render={({ field: { onChange, value } }) => (
                      <DateInput label="Start date" value={value} onChange={onChange} error={errors.startDate?.message} />
                    )}
                  />

                  {mutation.isError ? (
                    <View className="mb-4 flex-row items-center gap-2 rounded-xl bg-rose-50 px-4 py-3">
                      <Ionicons name="alert-circle-outline" size={16} color="#e11d48" />
                      <Text className="flex-1 text-sm text-rose-600">
                        {mutation.error instanceof ApiError ? mutation.error.message : 'Something went wrong. Please try again.'}
                      </Text>
                    </View>
                  ) : null}

                  <PrimaryButton
                    label="Send Team Request"
                    onPress={onSubmit}
                    disabled={mutation.isPending}
                    loading={mutation.isPending}
                  />
                </Card>
              )}
            </>
          )}
        </View>
        <View className="min-w-0 lg:flex-1">
          <FeedbackReceived />
        </View>
      </View>
    </ScreenContainer>
  );
}

function FeedbackReceived() {
  const { data: feedback, isLoading, isError, refetch } = useQuery({
    queryKey: ['feedback', 'me'],
    queryFn: feedbackService.listFeedbackForMe,
  });

  return (
    <View>
      <SectionTitle title="Formative feedback" description="Daily feedback from your supervisors." />

      {isLoading ? (
        <LoadingState compact />
      ) : isError ? (
        <ErrorState title="Could not load feedback" onRetry={() => refetch()} />
      ) : !feedback || feedback.length === 0 ? (
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title="No feedback yet"
          description="Your supervisors' daily feedback will show up here."
        />
      ) : (
        <View className="gap-3">
          {[...feedback]
            .sort((a, b) => b.feedbackDate.localeCompare(a.feedbackDate))
            .map((entry) => (
              <FeedbackCard key={entry.id} entry={entry} />
            ))}
        </View>
      )}
    </View>
  );
}

function FeedbackCard({ entry }: { entry: WeeklyFeedback }) {
  return (
    <Card>
      <Text className="mb-2 text-xs font-medium text-slate-500">{entry.feedbackDate}</Text>
      <Text className="text-sm text-slate-700">{entry.feedback}</Text>
    </Card>
  );
}

function TeamRequestCard({ request }: { request: TeamRequest }) {
  return (
    <Card>
      <View className="mb-2 flex-row flex-wrap items-center justify-between gap-2">
        <Text className="shrink text-[15px] font-semibold text-slate-900">{request.fieldworkDescription}</Text>
        {request.formedPracticumId ? <Badge label="Team formed" tone="success" /> : null}
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Badge label={`Faculty: ${request.facultyDecision}`} tone={DECISION_TONE[request.facultyDecision]} />
        <Badge label={`Agency: ${request.agencyDecision}`} tone={DECISION_TONE[request.agencyDecision]} />
      </View>
    </Card>
  );
}
