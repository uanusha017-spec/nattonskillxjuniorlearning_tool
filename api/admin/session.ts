import { verifyAdminSessionToken } from '../../server/adminAuth.js';
import type { ApiRequest, ApiResponse } from '../_ttsLib.js';

interface ExtendedRequest extends ApiRequest {
  headers?: Record<string, string | string[] | undefined>;
}

function getBearerFromHeaders(headers?: Record<string, string | string[] | undefined>): string {
  const raw = headers?.authorization || headers?.Authorization;
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (typeof val !== 'string' || !val.startsWith('Bearer ')) return '';
  return val.slice(7).trim();
}

export default async function handler(req: ExtendedRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const token = getBearerFromHeaders(req.headers);
  const session = verifyAdminSessionToken(token);
  if (!session) {
    res.status(401).json({ authenticated: false });
    return;
  }

  res.status(200).json({
    authenticated: true,
    username: session.username,
    expiresAt: new Date(session.exp).toISOString(),
  });
}
