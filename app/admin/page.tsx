import { isAdmin } from '@/lib/auth';
import { localStorage, supabaseConfigured } from '@/lib/store';
import Studio from '@/components/studio';
export const dynamic = 'force-dynamic';
export default async function Admin() { return <Studio authenticated={await isAdmin()} local={localStorage || supabaseConfigured} configured={!!process.env.ADMIN_PASSWORD && !!process.env.SESSION_SECRET} />; }
