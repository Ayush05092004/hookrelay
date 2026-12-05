import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { ApiKeysModule } from './api-keys/api-keys.module';
import { EndpointsModule } from './endpoints/endpoints.module';
import { QueueModule } from './queue/queue.module';
import { EventsModule } from './events/events.module';

@Controller('health')
class HealthController {
  @Get()
  check() {
    return { status: 'ok', service: 'hookrelay-api', timestamp: new Date().toISOString() };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    AuthModule,
    ApiKeysModule,
    EndpointsModule,
    QueueModule,
    EventsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
