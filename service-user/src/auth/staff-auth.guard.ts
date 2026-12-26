import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  FirebaseAuthGuard,
  type AuthenticatedRequest,
} from './firebase-auth.guard';

const STAFF_ROLES = ['ADMIN', 'OPERATOR', 'READ_ONLY'];

function readPart(part: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(
      Buffer.from(part, 'base64url').toString('utf8'),
    );
    return value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * For the admin console. Accepts the staff keys made by scripts/create-staff-key.js, which the
 * ingestion service also accepts, and otherwise falls back to a Firebase sign-in.
 * Use it only on staff routes: a staff key must never open a candidate's own pages.
 */
@Injectable()
export class StaffAuthGuard implements CanActivate {
  private readonly firebase = new FirebaseAuthGuard();

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const parts = token.split('.');

    // Firebase never signs with HS256, so the two kinds cannot be confused
    if (parts.length !== 3 || readPart(parts[0])?.alg !== 'HS256') {
      return this.firebase.canActivate(context);
    }
    request.user = this.verifyStaffKey(parts);
    return true;
  }

  private verifyStaffKey([
    header,
    body,
    signature,
  ]: string[]): AuthenticatedRequest['user'] {
    const secret = process.env.ADMIN_TOKEN_SECRET;
    const expected = createHmac('sha256', secret || '')
      .update(`${header}.${body}`)
      .digest();
    const actual = Buffer.from(signature, 'base64url');
    const claims = readPart(body);

    if (
      !secret ||
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected) ||
      claims?.iss !== 'seekers-auth' ||
      claims.aud !== 'seekers-admin' ||
      typeof claims.sub !== 'string' ||
      !claims.sub ||
      typeof claims.role !== 'string' ||
      !STAFF_ROLES.includes(claims.role)
    ) {
      throw new UnauthorizedException({
        code: 'INVALID_STAFF_KEY',
        message: 'Invalid staff access key.',
      });
    }
    if (typeof claims.exp !== 'number' || claims.exp * 1000 <= Date.now()) {
      throw new UnauthorizedException({
        code: 'TOKEN_EXPIRED',
        message: 'Staff access key has expired.',
      });
    }
    return {
      uid: claims.sub,
      sub: claims.sub,
      role: claims.role,
    } as AuthenticatedRequest['user'];
  }
}
