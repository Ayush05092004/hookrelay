import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { hashApiKey } from '../common/crypto.util';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const rawKey = request.headers['x-api-key'] as string | undefined;

    if (!rawKey) {
      throw new UnauthorizedException('Missing x-api-key header');
    }

    const keyHash = hashApiKey(rawKey);
    const apiKey = await this.prisma.apiKey.findUnique({
      where: { keyHash },
      include: { user: true },
    });

    if (!apiKey || !apiKey.isActive) {
      throw new UnauthorizedException('Invalid or revoked API key');
    }

    const limitResult = await this.redis.checkRateLimit(
      `apikey:${apiKey.id}`,
      apiKey.rateLimitPerMin,
    );

    response.setHeader('X-RateLimit-Limit', String(apiKey.rateLimitPerMin));
    response.setHeader('X-RateLimit-Remaining', String(limitResult.remaining));
    response.setHeader('X-RateLimit-Reset', String(limitResult.resetInSeconds));

    if (!limitResult.allowed) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Rate limit exceeded (${apiKey.rateLimitPerMin} req/min). Retry in ${limitResult.resetInSeconds}s.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Fire-and-forget lastUsedAt update
    this.prisma.apiKey
      .update({
        where: { id: apiKey.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => undefined);

    request.user = {
      id: apiKey.user.id,
      email: apiKey.user.email,
      name: apiKey.user.name,
    };
    return true;
  }
}
