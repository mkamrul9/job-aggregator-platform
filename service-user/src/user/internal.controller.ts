import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Query,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import { UserRepository } from './user.repository';

const PAGE_SIZE = 1000;

/**
 * Service-to-service endpoints. The gateway only forwards /users and /reports, so these are
 * reachable from the private network alone, and still require the shared service key.
 */
@Controller('internal')
export class InternalController {
  constructor(private readonly userRepository: UserRepository) {}

  @Get('alerts')
  async listActiveAlerts(
    @Headers('x-service-key') key?: string,
    @Query('after') after?: string,
  ) {
    this.requireServiceKey(key);
    const alerts = await this.userRepository.listActiveAlertsWithEmail(
      after || '',
      PAGE_SIZE,
    );
    return {
      items: alerts.map((a) => ({
        id: a.id,
        candidate_id: a.userId,
        email: a.user.email.trim().toLowerCase(),
        email_verified: a.user.emailVerified,
        query: a.query,
        location: a.location,
        frequency: a.frequency,
        active: a.active,
        source_updated_at: a.updatedAt.toISOString(),
      })),
      next: alerts.length === PAGE_SIZE ? alerts[PAGE_SIZE - 1].id : null,
    };
  }

  private requireServiceKey(provided?: string) {
    const expected = process.env.INTERNAL_SERVICE_KEY;
    const digest = (v: string) => createHash('sha256').update(v).digest();
    if (
      !expected ||
      expected.length < 16 ||
      !provided ||
      !timingSafeEqual(digest(provided), digest(expected))
    ) {
      throw new ForbiddenException('Service credentials required.');
    }
  }
}
