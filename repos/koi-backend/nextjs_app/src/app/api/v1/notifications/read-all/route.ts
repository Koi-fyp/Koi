import { NextRequest } from 'next/server';
import { communityRoute } from '@/lib/platform/server/community-http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** Batch 10 (3.2): mark all read in one transaction. */
export function POST(req: NextRequest) { return communityRoute(req, 'readAllNotifications'); }
