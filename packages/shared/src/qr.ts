export type LoktaQr =
  | { kind: 'station'; stationId: string; nonce: string }
  | { kind: 'access'; token: string }
  | { kind: 'invalid'; reason: 'not_lokta' | 'malformed' };

const PREFIX = 'LOKTA:';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeStationQr(stationId: string, nonce: string): string {
  return `${PREFIX}S:${stationId}:${nonce}`;
}

export function encodeAccessQr(token: string): string {
  return `${PREFIX}A:${token}`;
}

export function parseLoktaQr(text: string): LoktaQr {
  const value = text.trim();
  if (!value.startsWith(PREFIX)) return { kind: 'invalid', reason: 'not_lokta' };
  const [kind, ...rest] = value.slice(PREFIX.length).split(':');

  if (kind === 'S' && rest.length === 2) {
    const [stationId = '', nonce = ''] = rest;
    if (UUID_RE.test(stationId) && nonce.length > 0) return { kind: 'station', stationId, nonce };
  }
  if (kind === 'A' && rest.length === 1 && rest[0]) {
    return { kind: 'access', token: rest[0] };
  }
  return { kind: 'invalid', reason: 'malformed' };
}
