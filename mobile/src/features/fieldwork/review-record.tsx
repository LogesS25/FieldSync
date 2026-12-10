import { useQuery } from '@tanstack/react-query';
import { Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import * as practicumService from '@/services/practicums';

export function useAssignedStudentNames() {
  const { data } = useQuery({ queryKey: ['students'], queryFn: practicumService.listMyStudents });
  return new Map(data?.map((student) => [student.practicumId, student.studentName]));
}

export function ReviewRecordHeading({ studentName, detail }: { studentName?: string; detail: string }) {
  return (
    <View className="mb-3 flex-row items-center gap-3">
      <Avatar name={studentName ?? 'Student'} />
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-semibold text-slate-900">{studentName ?? 'Student submission'}</Text>
        <Text className="mt-0.5 text-sm text-slate-600">{detail}</Text>
      </View>
    </View>
  );
}
