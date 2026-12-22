import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

// Server-side scrypt digests (never store plaintext credentials in source files)
const BOOTSTRAP_USERNAME_SALT = 'natt_u_v1_salt_93a1';
const BOOTSTRAP_USERNAME_DIGEST =
  '33c24d22c0682f52fd5e1728ba1a32cf2e8c9aff8678823cdbdfc33331ba7ea5';
const BOOTSTRAP_PASSWORD_SALT = 'natt_p_v1_salt_71f4';
const BOOTSTRAP_PASSWORD_DIGEST =
  '4f1f3b8a5e3078bb1f067014f88b2dca76b6af904777e195e282bb4090ad31106abc893d6624f5e80cefa8feab721eb499a4f88f3e3ad0f19b70ed4d0571d405';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const revokedTokenIds = new Set<string>();
const failedLoginTracker = new Map<string, { count: number; resetAt: number }>();

function safeCompareBuffers(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyScryptMatch(
  input: string,
  salt: string,
  expectedHex: string,
  keyLen: number
): boolean {
  const derived = crypto.scryptSync(input, salt, keyLen);
  const expected = Buffer.from(expectedHex, 'hex');
  return safeCompareBuffers(derived, expected);
}

export function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const entry = failedLoginTracker.get(clientKey);
  if (!entry || now > entry.resetAt) return false;
  return entry.count >= 10;
}

export function recordLoginFailure(clientKey: string): void {
  const now = Date.now();
  const entry = failedLoginTracker.get(clientKey);
  if (!entry || now > entry.resetAt) {
    failedLoginTracker.set(clientKey, { count: 1, resetAt: now + 10 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(clientKey: string): void {
  failedLoginTracker.delete(clientKey);
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  const cleanUser = username.trim().toLowerCase();
  const cleanPass = password;
  if (!cleanUser || !cleanPass) return false;

  const rawEnvUser = process.env.ADMIN_USERNAME?.trim().toLowerCase() || '';
  const rawEnvPass = process.env.ADMIN_PASSWORD?.trim() || '';
  const hasRealEnvOverride =
    rawEnvUser.length > 0 &&
    rawEnvPass.length > 0 &&
    !rawEnvUser.startsWith('my_') &&
    !rawEnvPass.startsWith('my_');

  if (hasRealEnvOverride) {
    const userOk = safeCompareBuffers(
      crypto.createHash('sha256').update(cleanUser).digest(),
      crypto.createHash('sha256').update(rawEnvUser).digest()
    );
    const passOk = safeCompareBuffers(
      crypto.createHash('sha256').update(cleanPass).digest(),
      crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD as string).digest()
    );
    return userOk && passOk;
  }

  const userMatch = verifyScryptMatch(
    cleanUser,
    BOOTSTRAP_USERNAME_SALT,
    BOOTSTRAP_USERNAME_DIGEST,
    32
  );
  const passMatch = verifyScryptMatch(
    cleanPass,
    BOOTSTRAP_PASSWORD_SALT,
    BOOTSTRAP_PASSWORD_DIGEST,
    64
  );
  return userMatch && passMatch;
}

export interface AdminSessionPayload {
  jti: string;
  username: string;
  exp: number;
}

export function issueAdminSessionToken(username: string): {
  token: string;
  expiresAt: string;
  username: string;
} {
  const payload: AdminSessionPayload = {
    jti: crypto.randomBytes(16).toString('hex'),
    username: username.trim().toLowerCase(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(payload.exp).toISOString(),
    username: payload.username,
  };
}

export function verifyAdminSessionToken(token: string): AdminSessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (!safeCompareBuffers(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as AdminSessionPayload;
    if (!parsed || typeof parsed.jti !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeAdminSessionToken(token: string): void {
  const session = verifyAdminSessionToken(token);
  if (session) {
    revokedTokenIds.add(session.jti);
  }
}

export function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = verifyAdminSessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  (req as Request & { adminSession?: AdminSessionPayload }).adminSession = session;
  next();
}
