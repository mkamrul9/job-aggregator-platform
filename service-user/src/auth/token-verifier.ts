import type { Request } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { BoundedCache } from '../user/bounded-cache';
import { getFirebaseAuth } from './firebase-admin.provider';

const RECHECK_MS = 60_000;

/**
 * Verifies ID tokens, including revocation. The revocation check is a network call to Firebase, so
 * a token that just passed is trusted for up to a minute. Requests that export or erase an
 * account, or use admin rights, are always checked in full.
 */
export class TokenVerifier {
  private readonly verified = new BoundedCache<DecodedIdToken>(5000);

  async verify(token: string, request: Request): Promise<DecodedIdToken> {
    const path = request.originalUrl || request.url || '';
    const sensitive = /account|export|delete|admin|reports/i.test(path);
    if (!sensitive) {
      const known = this.verified.get(token);
      if (known) return known;
    }
    const decoded = await getFirebaseAuth().verifyIdToken(token, true);
    const lifetime = decoded.exp ? decoded.exp * 1000 - Date.now() : 0;
    if (lifetime > 0) {
      this.verified.set(token, decoded, Math.min(RECHECK_MS, lifetime));
    }
    return decoded;
  }
}
