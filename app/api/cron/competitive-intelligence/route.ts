import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { runIntelligence } from '@/app/lib/competitive-intelligence';

export const runtime = 'nodejs';
export const maxDuration = 120;


export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  const isCron = authHeader === `Bearer ${process.env.CRON_SECRET}`;
  if (!isCron) {
    // Allow admin users to trigger manually
    const { requireAdminApi } = await import('@/lib/admin-auth');
    const denied = await requireAdminApi(req as any);
    if (denied) return denied;
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const result = await runIntelligence(supabase);
  return NextResponse.json(result);
}
