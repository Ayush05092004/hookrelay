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
    this.client = new Redis(this.getConnectionOptions());
  }

  getClient(): Redis {
    return this.client;
  }

  getConnectionOptions() {
    const rawRedisUrl = this.config.get<string>('REDIS_URL');
    const redisUrl = rawRedisUrl
      ?.trim()
      .replace(/^=+/, '')
      .replace(/^["']|["']$/g, '');
    if (redisUrl) {
      const parsed = new URL(redisUrl);
      return {
        host: parsed.hostname,
        port: Number(parsed.port || 6379),
        username: parsed.username || undefined,
        password: parsed.password || undefined,
        tls: parsed.protocol === 'rediss:' ? {} : undefined,
        maxRetriesPerRequest: null,
      };
    }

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
