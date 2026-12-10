import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { LabeledInput } from '@/components/ui/labeled-input';
import { LoadingState } from '@/components/ui/loading-state';
import { PillSelect } from '@/components/ui/pill-select';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionTitle } from '@/components/ui/section-title';
import { ApiError } from '@/lib/api-client';
import * as changes from '@/services/assignment-changes';
import * as directory from '@/services/directory';
import * as team from '@/services/teamrequests';

const HISTORY_KEY = ['assignment-changes', 'me'] as const;

export function AssignmentChangesPanel() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [agencyId, setAgencyId] = useState('');
  const [facultySupervisorId, setFaculty] = useState('');
  const [agencySupervisorId, setAgencySupervisor] = useState('');
  const [reason, setReason] = useState('');

  const history = useQuery({ queryKey: HISTORY_KEY, queryFn: changes.listMyAssignmentChanges });
  const pending = history.data?.some((change) => change.status === 'pending');
  const agencies = useQuery({ queryKey: ['agencies', 'mine'], queryFn: directory.listMyAgencies, enabled: showForm });
  const faculty = useQuery({ queryKey: ['faculty-supervisors', 'mine'], queryFn: team.listMyFacultySupervisors, enabled: showForm });
  const supervisors = useQuery({
    queryKey: ['agency-supervisors', agencyId],
    queryFn: () => team.listAgencySupervisors(agencyId),
    enabled: showForm && Boolean(agencyId),
  });

  const submit = useMutation({
    mutationFn: changes.requestAssignmentChange,
    onSuccess: async () => {
      setShowForm(false);
      setAgencyId('');
      setFaculty('');
      setAgencySupervisor('');
      setReason('');
      await queryClient.invalidateQueries({ queryKey: HISTORY_KEY });
    },
  });

  return (
    <View className="mt-5 gap-3">
      <SectionTitle title="Assignment changes" description="Request a change to your placement or supervisors for administrator review." />
      {history.isLoading ? <LoadingState compact /> : null}
      {history.isError ? <ErrorState onRetry={() => history.refetch()} /> : null}
      {history.data?.map((change) => (
        <Card key={change.id}>
          <Text className="mb-2 font-semibold text-slate-900">{change.reason}</Text>
          <Badge label={change.status} tone={change.status === 'approved' ? 'success' : change.status === 'rejected' ? 'danger' : 'warning'} />
        </Card>
      ))}
      {!showForm && history.isSuccess && !pending ? (
        <PrimaryButton label="Request assignment change" variant="outline" onPress={() => setShowForm(true)} />
      ) : null}
      {showForm && !pending ? (
        <Card>
          <SectionTitle title="Proposed assignment" description="Select the complete team you want, including anyone staying on." />
          {agencies.isError || faculty.isError || supervisors.isError ? (
            <ErrorState title="Could not load the directory" onRetry={() => {
              agencies.refetch();
              faculty.refetch();
              if (agencyId) supervisors.refetch();
            }} />
          ) : (
            <>
              <FormField label="Agency">
                {agencies.isLoading ? <LoadingState compact /> : (
                  <PillSelect options={(agencies.data ?? []).map((agency) => ({ value: agency.id, label: agency.name }))}
                    value={agencyId} onChange={(id) => { setAgencyId(id); setAgencySupervisor(''); }} />
                )}
              </FormField>
              <FormField label="Faculty supervisor">
                {faculty.isLoading ? <LoadingState compact /> : (
                  <PillSelect options={(faculty.data ?? []).map((user) => ({ value: user.id, label: user.fullName }))}
                    value={facultySupervisorId} onChange={setFaculty} />
                )}
              </FormField>
              <FormField label="Agency supervisor" hint={agencyId ? undefined : 'Pick an agency first.'}>
                {supervisors.isLoading ? <LoadingState compact /> : (
                  <PillSelect options={(supervisors.data ?? []).map((user) => ({ value: user.id, label: user.fullName }))}
                    value={agencySupervisorId} onChange={setAgencySupervisor} />
                )}
              </FormField>
              <LabeledInput label="Reason" value={reason} onChangeText={setReason} maxLength={2000} multiline />
              {submit.isError ? (
                <Text accessibilityRole="alert" className="mb-3 text-sm text-rose-700">
                  {submit.error instanceof ApiError ? submit.error.message : 'Could not submit this change.'}
                </Text>
              ) : null}
              <PrimaryButton label="Send change request" loading={submit.isPending}
                disabled={!(agencyId && facultySupervisorId && agencySupervisorId && reason.trim())}
                onPress={() => submit.mutate({ agencyId, facultySupervisorId, agencySupervisorId, reason: reason.trim() })} />
            </>
          )}
          <View className="mt-2">
            <PrimaryButton label="Cancel" variant="outline" disabled={submit.isPending} onPress={() => setShowForm(false)} />
          </View>
        </Card>
      ) : null}
    </View>
  );
}
