import { NextRequest } from 'next/server';
import { communityRoute } from '@/lib/platform/server/community-http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** Batch 10 (3.2): the cheap notification poll (two counts). */
export function GET(req: NextRequest) { return communityRoute(req, 'notificationCount'); }
