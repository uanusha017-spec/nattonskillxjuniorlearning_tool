import {
  clearLoginFailures,
  isRateLimited,
  issueAdminSessionToken,
  recordLoginFailure,
  verifyAdminCredentials,
} from '../../server/adminAuth.js';
import type { ApiRequest, ApiResponse } from '../_ttsLib.js';

interface ExtendedRequest extends ApiRequest {
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

export default async function handler(req: ExtendedRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const forwarded = req.headers?.['x-forwarded-for'];
  const rawIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0]
      : req.socket?.remoteAddress || 'unknown';
  const clientKey = String(rawIp || 'unknown').trim() || 'unknown';

  if (isRateLimited(clientKey)) {
    res.status(429).json({
      error: 'Too many login attempts. Please wait a few minutes and try again.',
    });
    return;
  }

  const body = req.body || {};
  const username = typeof body.username === 'string' ? body.username : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!verifyAdminCredentials(username, password)) {
    recordLoginFailure(clientKey);
    res.status(401).json({ error: 'Invalid admin username or password.' });
    return;
  }

  clearLoginFailures(clientKey);
  const session = issueAdminSessionToken(username);
  res.status(200).json(session);
}
