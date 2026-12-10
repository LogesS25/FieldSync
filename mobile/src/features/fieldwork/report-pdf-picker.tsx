import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { FormField } from '@/components/ui/form-field';
import type { PickedFile } from '@/services/dailyreports';

interface Props {
  file: PickedFile | null;
  onChange: (file: PickedFile | null) => void;
  disabled?: boolean;
  replacement?: boolean;
}

export function ReportPdfPicker({ file, onChange, disabled, replacement = false }: Props) {
  const [error, setError] = useState<string>();

  async function pickFile() {
    setError(undefined);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', base64: false });
      const asset = result.assets?.[0];
      if (!asset) return;
      if (asset.size && asset.size > 20 * 1024 * 1024) {
        onChange(null);
        setError('Choose a PDF no larger than 20 MiB.');
        return;
      }
      onChange({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/pdf', webFile: asset.file });
    } catch {
      setError('Could not open the file picker. Please try again.');
    }
  }

  const label = replacement ? 'Choose replacement PDF' : 'Choose a PDF';
  return (
    <FormField label={replacement ? 'Replacement file' : 'Report file'} error={error}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={file ? (replacement ? 'Change replacement PDF' : 'Change PDF') : label}
        onPress={pickFile}
        disabled={disabled}
        className={`flex-row items-center gap-2 rounded-xl border border-dashed px-4 py-3.5 active:opacity-70 ${
          file ? 'border-brand-300 bg-brand-50' : 'border-slate-300 bg-slate-50'
        }`}
      >
        <Ionicons name={file ? 'document-attach-outline' : 'cloud-upload-outline'} size={18} color={file ? '#24513e' : '#657064'} />
        <Text numberOfLines={2} className={`min-w-0 flex-1 text-sm ${file ? 'font-medium text-brand-700' : 'text-slate-600'}`}>
          {file?.name ?? label}
        </Text>
      </Pressable>
    </FormField>
  );
}
