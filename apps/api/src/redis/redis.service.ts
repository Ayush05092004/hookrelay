import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetInSeconds: number;
}

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;

  constructor(private readonly config: ConfigService) {
    this.client = new Redis({
      host: this.config.get<string>('REDIS_HOST', 'localhost'),
      port: Number(this.config.get<number>('REDIS_PORT', 6379)),
      password: this.config.get<string>('REDIS_PASSWORD') || undefined,
      maxRetriesPerRequest: null,
    });
  }

  getClient(): Redis {
    return this.client;
  }

  getConnectionOptions() {
    return {
      host: this.config.get<string>('REDIS_HOST', 'localhost'),
      port: Number(this.config.get<number>('REDIS_PORT', 6379)),
      password: this.config.get<string>('REDIS_PASSWORD') || undefined,
      maxRetriesPerRequest: null,
    };
  }

  /**
   * Fixed-window Redis rate limiter keyed per API key and minute bucket.
   */
  async checkRateLimit(
    identifier: string,
    limitPerMin: number,
  ): Promise<RateLimitResult> {
    const windowSeconds = 60;
    const key = `ratelimit:${identifier}`;
    const current = await this.client.incr(key);

    if (current === 1) {
      await this.client.expire(key, windowSeconds);
    }

    const ttl = await this.client.ttl(key);
    const resetInSeconds = ttl > 0 ? ttl : windowSeconds;
    const allowed = current <= limitPerMin;
    const remaining = Math.max(0, limitPerMin - current);

    return { allowed, remaining, resetInSeconds };
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }
}
