import { resolveSupabaseUrl } from '../src/lib/supabaseUrl';

describe('resolveSupabaseUrl', () => {
  it('on a phone, a loopback address becomes the laptop the app was loaded from', () => {
    expect(resolveSupabaseUrl('http://127.0.0.1:54321', { hostUri: '10.228.2.143:8081' })).toBe('http://10.228.2.143:54321');
    expect(resolveSupabaseUrl('http://localhost:54321', { hostUri: '192.168.1.17:8081' })).toBe('http://192.168.1.17:54321');
  });

  it('in a browser, it follows the page host', () => {
    expect(resolveSupabaseUrl('http://127.0.0.1:54321', { webHost: 'localhost' })).toBe('http://localhost:54321');
    expect(resolveSupabaseUrl('http://127.0.0.1:54321', { webHost: '10.228.2.143' })).toBe('http://10.228.2.143:54321');
  });

  it('an explicit non-local address is kept as configured', () => {
    expect(resolveSupabaseUrl('https://abc.supabase.co', { hostUri: '10.228.2.143:8081' })).toBe('https://abc.supabase.co');
    expect(resolveSupabaseUrl('http://192.168.1.17:54321', { hostUri: '10.228.2.143:8081' })).toBe('http://192.168.1.17:54321');
  });

  it('without a dev host (a real build) nothing changes', () => {
    expect(resolveSupabaseUrl('http://127.0.0.1:54321', {})).toBe('http://127.0.0.1:54321');
  });

  it('a tunnel host is not mistaken for the laptop', () => {
    expect(resolveSupabaseUrl('http://127.0.0.1:54321', { hostUri: 'abc-anonymous-8081.exp.direct' })).toBe('http://127.0.0.1:54321');
  });
});
