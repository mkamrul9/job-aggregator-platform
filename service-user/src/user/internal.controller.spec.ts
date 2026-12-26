import { ForbiddenException } from '@nestjs/common';
import { InternalController } from './internal.controller';
import { BoundedCache } from './bounded-cache';
import type { UserRepository } from './user.repository';

describe('InternalController', () => {
  const key = 'k'.repeat(32);
  const alert = (id: string) => ({
    id,
    userId: 'u1',
    query: 'Python',
    location: null,
    frequency: 'DAILY',
    active: true,
    createdAt: new Date(),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    user: { email: ' U1@Example.com ', emailVerified: true },
  });
  const list = jest.fn();
  const controller = new InternalController({
    listActiveAlertsWithEmail: list,
  } as unknown as UserRepository);

  beforeEach(() => (process.env.INTERNAL_SERVICE_KEY = key));
  afterEach(() => delete process.env.INTERNAL_SERVICE_KEY);

  it('refuses missing, wrong and unconfigured keys', async () => {
    await expect(controller.listActiveAlerts()).rejects.toThrow(
      ForbiddenException,
    );
    await expect(controller.listActiveAlerts('wrong')).rejects.toThrow(
      ForbiddenException,
    );
    delete process.env.INTERNAL_SERVICE_KEY;
    await expect(controller.listActiveAlerts('')).rejects.toThrow(
      ForbiddenException,
    );
    expect(list).not.toHaveBeenCalled();
  });

  it('returns alerts with a cursor only when the page is full', async () => {
    list.mockResolvedValueOnce([alert('a')]);
    const short = await controller.listActiveAlerts(key);
    expect(short.items[0]).toMatchObject({
      candidate_id: 'u1',
      email: 'u1@example.com',
      source_updated_at: '2026-12-01T00:00:00.000Z',
    });
    expect(short.next).toBeNull();
    list.mockResolvedValueOnce(
      Array.from({ length: 1000 }, (_, i) => alert(`id${i}`)),
    );
    expect((await controller.listActiveAlerts(key, 'x')).next).toBe('id999');
  });
});

describe('BoundedCache', () => {
  it('expires entries and drops the oldest when full', () => {
    const cache = new BoundedCache<number>(2);
    cache.set('a', 1, 1000);
    cache.set('b', 2, 1000);
    cache.set('c', 3, 1000);
    expect([cache.get('a'), cache.get('b'), cache.get('c')]).toEqual([
      undefined,
      2,
      3,
    ]);
    cache.set('c', 4, -1);
    expect(cache.get('c')).toBeUndefined();
  });
});
