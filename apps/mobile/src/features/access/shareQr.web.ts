// expo-sharing cannot share local files on web; the share button is hidden there.
export const canShareQr = false;

export async function shareQr(_base64Png: string, _orderCode: string, _dialogTitle: string): Promise<void> {}
