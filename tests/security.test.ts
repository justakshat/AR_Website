import { afterAll, describe, expect, test } from 'bun:test';
import { createSession, passwordMatches, validSession, sameOrigin } from '../lib/auth';
import { assetSpec, safeAssetUrl } from '../lib/types';
const previousSecret = process.env.SESSION_SECRET;
const previousPassword = process.env.ADMIN_PASSWORD;
process.env.SESSION_SECRET = 'test-session-secret-that-is-at-least-32-characters';
process.env.ADMIN_PASSWORD = 'a-long-test-password-for-the-studio';
afterAll(() => { process.env.SESSION_SECRET = previousSecret; process.env.ADMIN_PASSWORD = previousPassword; });
describe('admin authentication', () => {
  test('uses the actual request host behind Next and rejects cross-origin writes', () => {
    expect(sameOrigin(new Request('http://localhost:3000', { headers: { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' } }))).toBe(true);
    expect(sameOrigin(new Request('https://studio.example.com', { headers: { host: 'studio.example.com', origin: 'https://evil.example.com' } }))).toBe(false);
    expect(sameOrigin(new Request('https://studio.example.com'))).toBe(false);
  });
  test('validates signed sessions and rejects tampering', () => {
    const token = createSession();
    expect(validSession(token)).toBe(true);
    expect(validSession(`${token.slice(0, -1)}${token.endsWith('0') ? '1' : '0'}`)).toBe(false);
    expect(validSession(undefined)).toBe(false);
    expect(validSession('malformed')).toBe(false);
    expect(validSession(`1.${token.split('.').slice(1).join('.')}`)).toBe(false);
  });
  test('rejects a session after the secret is rotated', () => {
    const token = createSession();
    const original = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = 'a-different-test-session-secret-for-rotation';
    expect(validSession(token)).toBe(false);
    process.env.SESSION_SECRET = original;
  });
  test('checks the configured password and fails closed without configuration', () => {
    expect(passwordMatches('a-long-test-password-for-the-studio')).toBe(true);
    expect(passwordMatches('wrong')).toBe(false);
    const original = process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_PASSWORD;
    expect(passwordMatches('')).toBe(false);
    process.env.ADMIN_PASSWORD = original;
  });
});
describe('uploads', () => {
  const id = 'a'.repeat(32);
  test('rejects path traversal, script uploads, and non-asset paths', () => {
    for (const path of ['../secrets.mp4', `assets/${id}/../file.jpg`, `assets/${id}/payload.svg`, `experiences/${id}/file.json`]) expect(() => assetSpec(path)).toThrow();
    expect(assetSpec(`assets/${id}/abc-123.mp4`).max).toBe(250 * 1024 * 1024);
  });
  test('rejects external URLs and active schemes', () => {
    for (const url of ['javascript:alert(1)', 'http://evil.test/test.jpg', 'https://example.com/test.mp4', 'https://fake.public.blob.vercel-storage.com.evil.test/a.mp4']) expect(() => safeAssetUrl(url)).toThrow();
    expect(safeAssetUrl(`https://store.private.blob.vercel-storage.com/assets/${id}/123.mp4`)).toContain('vercel-storage.com/assets/');
    expect(() => safeAssetUrl(`https://store.public.blob.vercel-storage.com/assets/${id}/123.mp4`)).toThrow();
  });
});
