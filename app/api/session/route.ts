import { NextResponse } from 'next/server';
import { COOKIE, cookieOptions, createSession, isAdmin, passwordMatches, sameOrigin } from '@/lib/auth';
import { localStorage } from '@/lib/store';
export const runtime = 'nodejs';
const failures = new Map<string, { count: number; until: number }>();
export async function GET() { return NextResponse.json({ authenticated: await isAdmin(), localStorage, configured: !!process.env.ADMIN_PASSWORD && !!process.env.SESSION_SECRET }, { headers: { 'Cache-Control': 'no-store' } }); }
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Invalid origin.' }, { status: 403 });
  if (!process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET) return NextResponse.json({ error: 'Admin access is not configured. Set ADMIN_PASSWORD and SESSION_SECRET.' }, { status: 503 });
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'local';
  const attempt = failures.get(ip);
  if (attempt && attempt.until > Date.now() && attempt.count >= 8) return NextResponse.json({ error: 'Too many attempts. Try again in 15 minutes.' }, { status: 429 });
  try {
    const body = await request.json();
    if (typeof body.password !== 'string' || body.password.length > 256 || !passwordMatches(body.password)) {
      if (failures.size > 1000) failures.clear();
      failures.set(ip, { count: (attempt && attempt.until > Date.now() ? attempt.count : 0) + 1, until: Date.now() + 15 * 60_000 });
      return NextResponse.json({ error: 'That password isn’t correct.' }, { status: 401 });
    }
    failures.delete(ip);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(COOKIE, createSession(), cookieOptions);
    return response;
  } catch { return NextResponse.json({ error: 'Could not sign in. Check your configuration.' }, { status: 400 }); }
}
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Invalid origin.' }, { status: 403 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE, '', { ...cookieOptions, maxAge: 0 });
  return response;
}
