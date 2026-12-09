import { redirect } from 'next/navigation';
import { Icon } from '@/components/brand';
import Scanner from '@/components/scanner';
import { listExperiences } from '@/lib/store';
import { ID_PATTERN } from '@/lib/types';
export const dynamic = 'force-dynamic';
export default async function Home() {
  const id = process.env.DEFAULT_EXPERIENCE_ID;
  if (id && ID_PATTERN.test(id)) redirect(`/e/${id}`);
  const active = (await listExperiences()).find(e => e.active);
  if (!active) return <main className="unavailable"><Icon name="scan" size={48} /><h1>Open your photo scanner</h1><p>No active experience is available right now.</p></main>;
  return <Scanner experience={{ ...active, imageUrl: `/api/assets/${active.id}/image`, targetUrl: `/api/assets/${active.id}/target`, videoUrl: `/api/assets/${active.id}/video` }} />;
}
