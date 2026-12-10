import { useState } from 'react';
import { View } from 'react-native';

import { LabeledInput } from '@/components/ui/labeled-input';
import { PrimaryButton } from '@/components/ui/primary-button';
import type { ReviewDecision } from '@/types/fieldwork';

interface Props {
  pending: boolean;
  onReview: (decision: Exclude<ReviewDecision, 'pending'>, comment?: string) => void;
}

export function ReviewActions({ pending, onReview }: Props) {
  const [showCorrection, setShowCorrection] = useState(false);
  const [comment, setComment] = useState('');

  if (showCorrection) {
    return (
      <View>
        <LabeledInput
          label="Correction needed"
          placeholder="Tell the student what to revise"
          multiline
          maxLength={2000}
          editable={!pending}
          value={comment}
          onChangeText={setComment}
        />
        <View className="flex-row gap-3">
          <View className="flex-1">
            <PrimaryButton label="Cancel" variant="outline" disabled={pending} onPress={() => {
              setComment('');
              setShowCorrection(false);
            }} />
          </View>
          <View className="flex-1">
            <PrimaryButton label="Send correction" variant="danger" disabled={pending || !comment.trim()}
              onPress={() => onReview('rejected', comment.trim())} />
          </View>
        </View>
      </View>
    );
  }
  return (
    <View className="flex-row gap-3">
      <View className="flex-1">
        <PrimaryButton label="Approve" disabled={pending} onPress={() => onReview('approved')} />
      </View>
      <View className="flex-1">
        <PrimaryButton label="Reject" variant="danger" disabled={pending} onPress={() => setShowCorrection(true)} />
      </View>
    </View>
  );
}
