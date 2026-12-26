import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'node:crypto';

const mockVerifyIdToken = jest.fn();

jest.mock('firebase-admin/app', () => ({
  getApps: jest.fn().mockReturnValue([{ name: '[DEFAULT]' }]),
  initializeApp: jest.fn(),
  applicationDefault: jest.fn(),
}));
jest.mock('firebase-admin/auth', () => ({
  getAuth: jest.fn().mockReturnValue({
    verifyIdToken: (...args: unknown[]): unknown => mockVerifyIdToken(...args),
  }),
}));

import { FirebaseAuthGuard } from './firebase-auth.guard';
import { StaffAuthGuard } from './staff-auth.guard';

const SECRET = 'unit-test-staff-secret';
const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

function makeKey(
  overrides: Record<string, unknown> = {},
  { secret = SECRET, alg = 'HS256' } = {},
) {
  const content = `${encode({ alg, typ: 'JWT' })}.${encode({
    iss: 'seekers-auth',
    aud: 'seekers-admin',
    sub: 'staff@example.test',
    role: 'OPERATOR',
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  })}`;
  const signature = createHmac('sha256', secret)
    .update(content)
    .digest('base64url');
  return `${content}.${signature}`;
}

describe('StaffAuthGuard', () => {
  const originalSecret = process.env.ADMIN_TOKEN_SECRET;
  const contextFor = (token?: string) => {
    const request: Record<string, unknown> = {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      url: '/admin/reports',
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { request, context };
  };

  beforeEach(() => {
    process.env.ADMIN_TOKEN_SECRET = SECRET;
    mockVerifyIdToken.mockReset();
  });

  afterAll(() => {
    if (originalSecret === undefined) delete process.env.ADMIN_TOKEN_SECRET;
    else process.env.ADMIN_TOKEN_SECRET = originalSecret;
  });

  it('accepts a valid staff key and passes on who it is and their role', async () => {
    const { request, context } = contextFor(makeKey());
    await expect(new StaffAuthGuard().canActivate(context)).resolves.toBe(true);
    expect(request.user).toMatchObject({
      uid: 'staff@example.test',
      role: 'OPERATOR',
    });
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
  });

  it.each([
    ['signed with another secret', makeKey({}, { secret: 'other' })],
    ['expired', makeKey({ exp: 1 })],
    ['without an expiry', makeKey({ exp: undefined })],
    ['from another issuer', makeKey({ iss: 'someone-else' })],
    ['for another audience', makeKey({ aud: 'seekers-api' })],
    ['without a person', makeKey({ sub: undefined })],
    ['with a candidate role', makeKey({ role: 'CANDIDATE' })],
    ['with a changed body', makeKey().replace(/\.[^.]+\./, `.${encode({})}.`)],
  ])('rejects a key %s', async (_name, token) => {
    const { request, context } = contextFor(token);
    await expect(
      new StaffAuthGuard().canActivate(context),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(request.user).toBeUndefined();
  });

  it('rejects every staff key when no secret is configured', async () => {
    delete process.env.ADMIN_TOKEN_SECRET;
    const { context } = contextFor(makeKey({}, { secret: '' }));
    await expect(
      new StaffAuthGuard().canActivate(context),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('still accepts a Firebase sign-in', async () => {
    mockVerifyIdToken.mockResolvedValue({ uid: 'admin-1', role: 'ADMIN' });
    const { request, context } = contextFor(makeKey({}, { alg: 'RS256' }));
    await expect(new StaffAuthGuard().canActivate(context)).resolves.toBe(true);
    expect(request.user).toMatchObject({ uid: 'admin-1' });
  });

  it('rejects unsigned tokens and requests without a key', async () => {
    mockVerifyIdToken.mockRejectedValue(new Error('not a Firebase token'));
    for (const token of [undefined, makeKey({}, { alg: 'none' })]) {
      await expect(
        new StaffAuthGuard().canActivate(contextFor(token).context),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    }
  });

  it('does not let a staff key open candidate pages', async () => {
    mockVerifyIdToken.mockRejectedValue(new Error('not a Firebase token'));
    await expect(
      new FirebaseAuthGuard().canActivate(contextFor(makeKey()).context),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
