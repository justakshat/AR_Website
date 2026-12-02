import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextResponse } from 'next/server';
import { isAdmin, sameOrigin } from '@/lib/auth';
import { assetSpec } from '@/lib/types';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    const body = await request.json() as HandleUploadBody;
    const result = await handleUpload({
      request, body,
      onBeforeGenerateToken: async (pathname) => {
        if (!sameOrigin(request) || !(await isAdmin())) throw new Error('Please sign in again.');
        const spec = assetSpec(pathname);
        return { allowedContentTypes: spec.types, maximumSizeInBytes: spec.max, addRandomSuffix: false, allowOverwrite: false, validUntil: Date.now() + 30 * 60_000 };
      },
      onUploadCompleted: async () => { /* The signed SDK callback never creates published experiences. */ },
    });
    return NextResponse.json(result);
  } catch { return NextResponse.json({ error: 'Upload unavailable. Sign in and check your Blob store connection.' }, { status: 400 }); }
}
