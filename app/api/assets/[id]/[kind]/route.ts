import { issueSignedToken, presignUrl } from '@vercel/blob';
import { getExperience, getSupabase, localStorage, supabaseConfigured } from '@/lib/store';
import { isAdmin } from '@/lib/auth';
import { ID_PATTERN, ASSET_PATTERN } from '@/lib/types';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params;
  const fields = { image: 'imageUrl', target: 'targetUrl', video: 'videoUrl' } as const;
  if (!ID_PATTERN.test(id) || !Object.hasOwn(fields, kind)) return new Response(null, { status: 404 });
  const record = await getExperience(id);
  if (!record || (!record.active && !(await isAdmin()))) return new Response(null, { status: 404 });
  const url = record[fields[kind as keyof typeof fields]];
  if (supabaseConfigured) {
    const key = url.startsWith('/api/media/') ? url.slice('/api/media/'.length) : new URL(url).pathname.slice(1);
    if (!ASSET_PATTERN.test(key) || !key.startsWith(`assets/${id}/`)) return new Response(null, { status: 404 });
    const { data, error } = await getSupabase().storage.from('ar-assets').createSignedUrl(key, 15 * 60);
    if (error || !data?.signedUrl) return new Response(null, { status: 404 });
    return new Response(null, { status: 307, headers: { Location: data.signedUrl, 'Cache-Control': 'private, no-store' } });
  }
  if (localStorage) return Response.redirect(new URL(url, request.url), 307);
  const pathname = new URL(url).pathname.slice(1);
  if (!ASSET_PATTERN.test(pathname) || !pathname.startsWith(`assets/${id}/`)) return new Response(null, { status: 404 });
  const validUntil = Date.now() + 15 * 60_000;
  const token = await issueSignedToken({ pathname, operations: ['get'], validUntil, token: process.env.BLOB_READ_WRITE_TOKEN });
  const { presignedUrl } = await presignUrl(token, { operation: 'get', pathname, access: 'private', validUntil });
  return new Response(null, { status: 307, headers: { Location: presignedUrl, 'Cache-Control': 'private, no-store' } });
}
