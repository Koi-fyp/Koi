import { NextRequest } from 'next/server';
import { communityRoute } from '@/lib/platform/server/community-http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** Open-thread change check: { relationship_id, message_count }. No message content. */
export function GET(req: NextRequest, { params }: { params: { id: string } }) { return communityRoute(req, 'messageHead', params.id); }
