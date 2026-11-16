import { channelApi } from '@/server/channel';

export const dynamic = 'force-dynamic';
// The channel API for resellers: the catalogue with prices and the partner's links (docs/channel-api.md).
export const GET = (req: Request) => channelApi(req, null);
