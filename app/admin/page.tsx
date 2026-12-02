import { isAdmin } from '@/lib/auth';
import { localStorage } from '@/lib/store';
import Studio from '@/components/studio';
export const dynamic = 'force-dynamic';
export default async function Admin() { return <Studio authenticated={await isAdmin()} local={localStorage} configured={!!process.env.ADMIN_PASSWORD && !!process.env.SESSION_SECRET} />; }
