import { cookies } from 'next/headers';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
export const COOKIE = 'arscan_admin';
const SESSION_SECONDS = 60 * 60 * 12;
function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error('Set SESSION_SECRET to at least 32 characters.');
  return value;
}
export function passwordMatches(password: string): boolean {
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured || configured.length < 12) return false;
  const salt = 'arscan-admin-password-v1';
  return timingSafeEqual(scryptSync(password, salt, 32), scryptSync(configured, salt, 32));
}
export function createSession(): string {
  const payload = `${Date.now() + SESSION_SECONDS * 1000}.${randomBytes(16).toString('hex')}`;
  return `${payload}.${createHmac('sha256', secret()).update(payload).digest('hex')}`;
}
export function validSession(token: string | undefined): boolean {
  if (!token || !process.env.SESSION_SECRET) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || !/^\d+$/.test(parts[0]) || !/^[a-f0-9]{32}$/.test(parts[1]) || !/^[a-f0-9]{64}$/.test(parts[2])) return false;
  if (Number(parts[0]) < Date.now() || Number(parts[0]) > Date.now() + SESSION_SECONDS * 1000 + 60_000) return false;
  const signature = createHmac('sha256', secret()).update(`${parts[0]}.${parts[1]}`).digest('hex');
  return timingSafeEqual(Buffer.from(parts[2], 'hex'), Buffer.from(signature, 'hex'));
}
export async function isAdmin() { return validSession((await cookies()).get(COOKIE)?.value); }
export async function requireAdmin() { if (!(await isAdmin())) throw new Error('Please sign in again.'); }
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const url = new URL(origin);
    const host = request.headers.get('host') || new URL(request.url).host;
    return url.host === host && (url.protocol === 'https:' || (!process.env.VERCEL && url.protocol === 'http:'));
  } catch { return false; }
}
export const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/', maxAge: SESSION_SECONDS };
