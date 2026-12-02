import { getExperience } from '@/lib/store';
import Scanner from '@/components/scanner';
import { Icon } from '@/components/brand';
export const dynamic = 'force-dynamic';
export default async function ExperiencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const experience = await getExperience(id);
  if (!experience || !experience.active) return <main className="unavailable"><Icon name="scan" size={48} /><h1>Scanner unavailable</h1><p>Please use the QR code provided with your photo, or contact the person who shared it.</p></main>;
  return <Scanner experience={{ ...experience, imageUrl: `/api/assets/${id}/image`, targetUrl: `/api/assets/${id}/target`, videoUrl: `/api/assets/${id}/video` }} />;
}
