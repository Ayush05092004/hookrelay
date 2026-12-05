import { Global, Module } from '@nestjs/common';
import { QueueService } from './queue.service';
import { WebhookProcessor } from './webhook.processor';

@Global()
@Module({
  providers: [QueueService, WebhookProcessor],
  exports: [QueueService],
})
export class QueueModule {}
