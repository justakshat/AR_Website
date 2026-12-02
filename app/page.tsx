import { redirect } from 'next/navigation';
import { Icon } from '@/components/brand';
import { ID_PATTERN } from '@/lib/types';
export const dynamic = 'force-dynamic';
export default function Home() {
  const id = process.env.DEFAULT_EXPERIENCE_ID;
  if (id && ID_PATTERN.test(id)) redirect(`/e/${id}`);
  return <main className="unavailable"><Icon name="scan" size={48} /><h1>Open your photo scanner</h1><p>Scan the QR code provided with your photo to watch its video.</p></main>;
}
