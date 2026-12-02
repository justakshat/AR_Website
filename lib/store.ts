import { get, head, list, put } from '@vercel/blob';
import { mkdir, readFile, readdir, rename, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Experience } from './types';
import { ID_PATTERN } from './types';
export const localStorage = !process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN;
const dataDir = path.join(process.cwd(), '.data');
async function readBlob(url: string): Promise<Experience> {
  const result = await get(url, { access: 'private', token: process.env.BLOB_READ_WRITE_TOKEN });
  if (!result || result.statusCode !== 200) throw new Error('Could not load the experience.');
  return new Response(result.stream).json();
}
export async function getExperience(id: string): Promise<Experience | null> {
  if (!ID_PATTERN.test(id)) return null;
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
export async function verifyUploadedAsset(url: string, id: string, extension: RegExp) {
  const pathname = url.startsWith('/') ? url.slice('/api/media/'.length) : new URL(url).pathname.slice(1);
  if (!pathname.startsWith(`assets/${id}/`) || !extension.test(pathname)) throw new Error('Uploaded file does not belong to this experience.');
  if (localStorage) { await stat(path.join(dataDir, pathname)); return; }
  await head(url, { token: process.env.BLOB_READ_WRITE_TOKEN });
}
