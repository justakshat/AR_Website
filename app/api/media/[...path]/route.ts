import { NextResponse } from 'next/server';
import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, open, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { isAdmin, sameOrigin } from '@/lib/auth';
import { getSupabase, localStorage, supabaseConfigured } from '@/lib/store';
import { ASSET_PATTERN, assetSpec } from '@/lib/types';
export const runtime = 'nodejs';
type Context = { params: Promise<{ path: string[] }> };
async function location(context: Context) {
  const key = (await context.params).path.join('/');
  if (!ASSET_PATTERN.test(key)) throw new Error('Invalid file.');
  return { key, file: path.join(process.cwd(), '.data', key) };
}
export async function PUT(request: Request, context: Context) {
  if (!localStorage && !supabaseConfigured) return new Response(null, { status: 404 });
  if (!sameOrigin(request) || !(await isAdmin())) return new Response(null, { status: 403 });
  const { key, file } = await location(context);
  const spec = assetSpec(key);
  const contentType = request.headers.get('content-type') || '';
  if (!request.body || !spec.types.includes(contentType)) return NextResponse.json({ error: 'Unsupported file type.' }, { status: 400 });
  if (supabaseConfigured) {
    try {
      const buf = Buffer.from(await request.arrayBuffer());
      if (buf.byteLength > spec.max) return NextResponse.json({ error: 'File is too large.' }, { status: 400 });
      const { error } = await getSupabase().storage.from('ar-assets').upload(key, buf, { contentType, upsert: false });
      if (error) throw new Error(error.message);
      return NextResponse.json({ url: `/api/media/${key}` });
    } catch {
      return NextResponse.json({ error: 'Could not upload this file. Check its size and retry.' }, { status: 400 });
    }
  }
  await mkdir(path.dirname(file), { recursive: true });
  let size = 0;
  let handle: FileHandle | undefined;
  try {
    handle = await open(/* turbopackIgnore: true */ file, 'wx');
    const limit = new Transform({ transform(chunk, _encoding, callback) { size += chunk.length; callback(size > spec.max ? new Error('File is too large.') : null, chunk); } });
    await pipeline(Readable.fromWeb(request.body as import('node:stream/web').ReadableStream), limit, handle.createWriteStream());
    return NextResponse.json({ url: `/api/media/${key}` });
  } catch {
    if (handle) { await handle.close().catch(() => {}); await unlink(file).catch(() => {}); }
    return NextResponse.json({ error: 'Could not upload this file. Check its size and retry.' }, { status: 400 });
  }
}
export async function GET(request: Request, context: Context) {
  if (process.env.VERCEL) return new Response(null, { status: 404 });
  try {
    const { key, file } = await location(context);
    const { size } = await stat(/* turbopackIgnore: true */ file);
    const headers = new Headers({ 'Content-Type': assetSpec(key).types[0], 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable' });
    let start = 0; let end = size - 1; let status = 200;
    const range = request.headers.get('range');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      if (!match[1]) start = Math.max(0, size - Number(match[2]));
      else { start = Number(match[1]); if (match[2]) end = Math.min(Number(match[2]), end); }
      if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      status = 206; headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    }
    headers.set('Content-Length', String(end - start + 1));
    return new Response(Readable.toWeb(createReadStream(/* turbopackIgnore: true */ file, { start, end })) as ReadableStream, { status, headers });
  } catch { return new Response(null, { status: 404 }); }
}
