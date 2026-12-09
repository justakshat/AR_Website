export interface Experience {
  id: string; title: string; message: string;
  imageUrl: string; targetUrl: string; videoUrl: string;
  active: boolean; createdAt: string; updatedAt: string;
}
export const ID_PATTERN = /^[a-f0-9]{32}$/;
export const MAX_VIDEO_BYTES = 250 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
export const MAX_TARGET_BYTES = 20 * 1024 * 1024;
export const ASSET_PATTERN = /^assets\/[a-f0-9]{32}\/[a-f0-9-]+\.(jpg|png|webp|mp4|mind)$/;
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') throw new Error('Please fill in the required fields.');
  return value.trim().slice(0, max);
}
export function assetSpec(path: string) {
  if (!ASSET_PATTERN.test(path)) throw new Error('Invalid upload path.');
  const ext = path.split('.').pop();
  if (ext === 'mp4') return { types: ['video/mp4'], max: MAX_VIDEO_BYTES };
  if (ext === 'mind') return { types: ['application/octet-stream'], max: MAX_TARGET_BYTES };
  return { types: [ext === 'jpg' ? 'image/jpeg' : `image/${ext}`], max: MAX_IMAGE_BYTES };
}
export function safeAssetUrl(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Missing uploaded file.');
  const allowLocalPath = !process.env.VERCEL || Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (allowLocalPath && /^\/api\/media\/assets\/[a-f0-9]{32}\/[a-f0-9-]+\.(jpg|png|webp|mp4|mind)$/.test(value)) return value;
  const url = new URL(value);
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.private\.blob\.vercel-storage\.com$/.test(url.hostname) || !ASSET_PATTERN.test(url.pathname.slice(1))) throw new Error('Use a file uploaded to this app.');
  return url.href;
}
