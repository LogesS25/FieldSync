import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

// The daily-report file endpoint requires an Authorization header, so it
// can't be opened as a plain URL — download it (native) or fetch it as a
// blob (web) with the current access token, then hand it to the platform's
// viewer.
export async function openAuthenticatedFile(url: string, accessToken: string, filename: string): Promise<void> {
  if (Platform.OS === 'web') {
    const preview = window.open('', '_blank');
    if (!preview) throw new Error('Could not open a preview tab');
    preview.opener = null;
    try {
      const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!response.ok) throw new Error('Could not download file');
      const objectUrl = URL.createObjectURL(await response.blob());
      preview.location.replace(objectUrl);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 120_000);
    } catch (error) {
      preview.close();
      throw error;
    }
    return;
  }

  const localUri = FileSystem.cacheDirectory + filename;
  const { uri, status } = await FileSystem.downloadAsync(url, localUri, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (status < 200 || status >= 300) throw new Error('Could not download file');

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri);
  }
}
