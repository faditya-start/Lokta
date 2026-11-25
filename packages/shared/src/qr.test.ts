import { describe, expect, it } from 'vitest';
import { encodeAccessQr, encodeStationQr, parseLoktaQr } from './qr';

const SID = '6f1c2a40-0000-4000-8000-000000000001';

describe('parseLoktaQr', () => {
  it('round-trips a station QR', () => {
    expect(parseLoktaQr(encodeStationQr(SID, 'a1b2c3d4'))).toEqual({ kind: 'station', stationId: SID, nonce: 'a1b2c3d4' });
  });
  it('round-trips an access QR', () => {
    expect(parseLoktaQr(encodeAccessQr('tok_123'))).toEqual({ kind: 'access', token: 'tok_123' });
  });
  it('trims whitespace and newlines from scanners', () => {
    expect(parseLoktaQr(`  ${encodeStationQr(SID, 'abc')}\n`).kind).toBe('station');
  });
  it('rejects non-LOKTA content', () => {
    expect(parseLoktaQr('https://example.com')).toEqual({ kind: 'invalid', reason: 'not_lokta' });
  });
  it('rejects malformed station ids and empty parts', () => {
    expect(parseLoktaQr('LOKTA:S:not-a-uuid:abc')).toEqual({ kind: 'invalid', reason: 'malformed' });
    expect(parseLoktaQr(`LOKTA:S:${SID}:`)).toEqual({ kind: 'invalid', reason: 'malformed' });
    expect(parseLoktaQr('LOKTA:A:')).toEqual({ kind: 'invalid', reason: 'malformed' });
    expect(parseLoktaQr('LOKTA:X:foo')).toEqual({ kind: 'invalid', reason: 'malformed' });
  });
});
