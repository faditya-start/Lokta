import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export const canShareQr = true;

/** Writes the QR (base64 PNG from react-native-qrcode-svg toDataURL) to the cache and opens the share sheet. */
export async function shareQr(base64Png: string, orderCode: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) return;
  const file = new File(Paths.cache, `lokta-qr-${orderCode}.png`);
  if (file.exists) file.delete();
  file.create();
  file.write(base64Png, { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle, UTI: 'public.png' });
}
