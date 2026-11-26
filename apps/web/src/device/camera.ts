/** Starts decoding QR codes from a camera into `video`; resolves to a stop function. */
export type StartCamera = (video: HTMLVideoElement, onText: (text: string) => void) => Promise<() => void>;

export const startZxingCamera: StartCamera = async (video, onText) => {
  const { BrowserQRCodeReader } = await import('@zxing/browser');
  const reader = new BrowserQRCodeReader();
  const controls = await reader.decodeFromVideoDevice(undefined, video, (result) => {
    if (result) onText(result.getText());
  });
  return () => controls.stop();
};
