import { NextResponse } from 'next/server';
import { isAdmin, sameOrigin } from '@/lib/auth';
import { deleteExperience, getExperience, listExperiences, saveExperience, verifyUploadedAsset } from '@/lib/store';
import { cleanText, ID_PATTERN, safeAssetUrl, type Experience } from '@/lib/types';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 });
  try { return NextResponse.json(await listExperiences()); }
  catch { return NextResponse.json({ error: 'Storage is not available. Check the storage connection.' }, { status: 503 }); }
}
async function save(request: Request, editing: boolean) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Invalid origin.' }, { status: 403 });
  try {
    const body = await request.json();
    if (!ID_PATTERN.test(body.id)) throw new Error('Invalid experience ID.');
    const existing = await getExperience(body.id);
    if (editing && !existing) return NextResponse.json({ error: 'Experience not found.' }, { status: 404 });
    if (!editing && existing) return NextResponse.json({ error: 'This experience already exists.' }, { status: 409 });
    const title = cleanText(body.title, 100);
    if (!title) throw new Error('Add a name for this experience.');
    const record: Experience = {
      id: body.id, title, message: cleanText(body.message ?? '', 300),
      imageUrl: safeAssetUrl(body.imageUrl), targetUrl: safeAssetUrl(body.targetUrl), videoUrl: safeAssetUrl(body.videoUrl),
      active: body.active !== false,
      createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    await Promise.all([
      verifyUploadedAsset(record.imageUrl, record.id, /\.(jpg|png|webp)$/),
      verifyUploadedAsset(record.targetUrl, record.id, /\.mind$/),
      verifyUploadedAsset(record.videoUrl, record.id, /\.mp4$/),
    ]);
    await saveExperience(record);
    return NextResponse.json(record, { status: editing ? 200 : 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not save this experience.' }, { status: 400 }); }
}
export async function POST(request: Request) { return save(request, false); }
export async function PATCH(request: Request) { return save(request, true); }
export async function DELETE(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Invalid origin.' }, { status: 403 });
  try {
    const body = await request.json();
    if (!ID_PATTERN.test(body.id)) throw new Error('Invalid experience ID.');
    await deleteExperience(body.id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not delete this experience.' }, { status: 400 });
  }
}
