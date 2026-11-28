const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * In development the local Supabase runs on the laptop that also serves the app. A loopback URL in
 * .env.local only works on that laptop, and the laptop's Wi-Fi address changes between networks,
 * so the host is taken from where the app was loaded instead:
 * - phone (Expo Go): the dev server address from Constants.expoConfig.hostUri, e.g. 10.228.2.143:8081;
 * - browser: the page's own host.
 * An explicit non-loopback URL (a LAN address or a hosted project) is always kept as configured.
 */
export function resolveSupabaseUrl(envUrl: string, dev: { hostUri?: string | null; webHost?: string | null }): string {
  let url: URL;
  try {
    url = new URL(envUrl);
  } catch {
    return envUrl;
  }
  if (!LOOPBACK.has(url.hostname)) return envUrl;

  const devHost = dev.webHost ?? dev.hostUri?.split(':')[0] ?? null;
  // a tunnel (*.exp.direct) does not reach the laptop's ports; only a LAN address or localhost does
  if (!devHost || !(IPV4.test(devHost) || LOOPBACK.has(devHost))) return envUrl;

  url.hostname = devHost;
  return url.toString().replace(/\/$/, '');
}
