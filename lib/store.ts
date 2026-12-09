import { del, get, head, list, put } from '@vercel/blob';
import { createClient } from '@supabase/supabase-js';
import { mkdir, readFile, readdir, rename, rm, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Experience } from './types';
import { ID_PATTERN } from './types';
export const supabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const localStorage = !supabaseConfigured && !process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN;
const dataDir = path.join(process.cwd(), '.data');
export function getSupabase() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function fromRow(row: Record<string, unknown>): Experience {
  return {
    id: String(row.id),
    title: String(row.title),
    message: String(row.message ?? ''),
    imageUrl: String(row.image_url),
    targetUrl: String(row.target_url),
    videoUrl: String(row.video_url),
    active: Boolean(row.active),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}
async function readBlob(url: string): Promise<Experience> {
  const result = await get(url, { access: 'private', token: process.env.BLOB_READ_WRITE_TOKEN });
  if (!result || result.statusCode !== 200) throw new Error('Could not load the experience.');
  return new Response(result.stream).json();
}
export async function getExperience(id: string): Promise<Experience | null> {
  if (!ID_PATTERN.test(id)) return null;
  if (supabaseConfigured) {
    const { data, error } = await getSupabase().from('experiences').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? fromRow(data) : null;
  }
  if (localStorage) {
    try { return JSON.parse(await readFile(path.join(dataDir, 'experiences', `${id}.json`), 'utf8')); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
  }
  let cursor: string | undefined;
  let latest: { pathname: string; url: string } | undefined;
  do {
    const result = await list({ prefix: `experiences/${id}/`, limit: 1000, cursor, token: process.env.BLOB_READ_WRITE_TOKEN });
    for (const blob of result.blobs) if (!latest || blob.pathname > latest.pathname) latest = blob;
    cursor = result.hasMore ? result.cursor : undefined;
  } while (cursor);
  return latest ? readBlob(latest.url) : null;
}
export async function listExperiences(): Promise<Experience[]> {
  if (supabaseConfigured) {
    const { data, error } = await getSupabase().from('experiences').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(fromRow);
  }
  if (localStorage) {
    await mkdir(path.join(dataDir, 'experiences'), { recursive: true });
    const files = await readdir(path.join(dataDir, 'experiences'));
    const records: Experience[] = await Promise.all(files.filter(f => /^[a-f0-9]{32}\.json$/.test(f)).map(async f => JSON.parse(await readFile(path.join(dataDir, 'experiences', f), 'utf8'))));
    return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const latest = new Map<string, { pathname: string; url: string }>();
  let cursor: string | undefined;
  do {
    const result = await list({ prefix: 'experiences/', limit: 1000, cursor, token: process.env.BLOB_READ_WRITE_TOKEN });
    for (const blob of result.blobs) {
      const id = blob.pathname.split('/')[1];
      if (!ID_PATTERN.test(id)) continue;
      if (!latest.has(id) || blob.pathname > latest.get(id)!.pathname) latest.set(id, blob);
    }
    cursor = result.hasMore ? result.cursor : undefined;
  } while (cursor);
  const records = await Promise.all([...latest.values()].map(b => readBlob(b.url)));
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function saveExperience(record: Experience) {
  if (!ID_PATTERN.test(record.id)) throw new Error('Invalid experience.');
  if (supabaseConfigured) {
    const { error } = await getSupabase().from('experiences').upsert({
      id: record.id,
      title: record.title,
      message: record.message,
      image_url: record.imageUrl,
      target_url: record.targetUrl,
      video_url: record.videoUrl,
      active: record.active,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    });
    if (error) throw new Error(error.message);
    return;
  }
  if (localStorage) {
    const dir = path.join(dataDir, 'experiences');
    await mkdir(dir, { recursive: true });
    const tmp = path.join(dir, `${record.id}.${randomUUID()}.tmp`);
    await writeFile(tmp, JSON.stringify(record));
    await rename(tmp, path.join(dir, `${record.id}.json`));
    return;
  }
  // Immutable revisions avoid stale CDN responses after updates or pausing.
  await put(`experiences/${record.id}/${Date.now()}-${randomUUID()}.json`, JSON.stringify(record), { access: 'private', token: process.env.BLOB_READ_WRITE_TOKEN, addRandomSuffix: false, contentType: 'application/json' });
}
export async function deleteExperience(id: string) {
  if (!ID_PATTERN.test(id)) throw new Error('Invalid experience.');
  if (supabaseConfigured) {
    const sb = getSupabase();
    const { data: files } = await sb.storage.from('ar-assets').list(`assets/${id}`);
    if (files?.length) await sb.storage.from('ar-assets').remove(files.map(f => `assets/${id}/${f.name}`));
    const { error } = await sb.from('experiences').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  if (localStorage) {
    await rm(path.join(dataDir, 'experiences', `${id}.json`), { force: true });
    await rm(path.join(dataDir, 'assets', id), { recursive: true, force: true });
    return;
  }
  let cursor: string | undefined;
  do {
    const result = await list({ prefix: `experiences/${id}/`, limit: 1000, cursor, token: process.env.BLOB_READ_WRITE_TOKEN });
    if (result.blobs.length) await del(result.blobs.map(b => b.url), { token: process.env.BLOB_READ_WRITE_TOKEN });
    cursor = result.hasMore ? result.cursor : undefined;
  } while (cursor);
}
export async function verifyUploadedAsset(url: string, id: string, extension: RegExp) {
  const pathname = url.startsWith('/') ? url.slice('/api/media/'.length) : new URL(url).pathname.slice(1);
  if (!pathname.startsWith(`assets/${id}/`) || !extension.test(pathname)) throw new Error('Uploaded file does not belong to this experience.');
  if (supabaseConfigured) {
    const dir = pathname.slice(0, pathname.lastIndexOf('/'));
    const name = pathname.slice(pathname.lastIndexOf('/') + 1);
    const { data, error } = await getSupabase().storage.from('ar-assets').list(dir, { search: name, limit: 1 });
    if (error || !data?.some(f => f.name === name)) throw new Error('Uploaded file was not found in storage.');
    return;
  }
  if (localStorage) { await stat(path.join(dataDir, pathname)); return; }
  await head(url, { token: process.env.BLOB_READ_WRITE_TOKEN });
}
