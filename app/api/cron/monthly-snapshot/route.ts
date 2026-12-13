import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendMonthlySnapshot } from '@/app/lib/monthly-snapshot';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: landlords,error:landlordError } = await supabase
    .from('profiles')
    .select('*')
    .eq('role', 'landlord')
    .not('email', 'is', null);

  if(landlordError)return NextResponse.json({error:'Unable to load snapshot recipients.'},{status:503});
  let sent = 0;
  for (const landlord of landlords || []) {
    try {
      await sendMonthlySnapshot(landlord, supabase);
      sent++;
    } catch (err: any) {
      console.error('[monthly-snapshot] Failed for', landlord.email, ':', err.message);
    }
  }

  return NextResponse.json({ success: true, sent });
}
