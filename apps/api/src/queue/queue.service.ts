import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { RedisService } from '../redis/redis.service';
import { WEBHOOK_QUEUE_NAME, WebhookDeliveryJobData } from './queue.constants';

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly queue: Queue<WebhookDeliveryJobData>;

  constructor(private readonly redis: RedisService) {
    this.queue = new Queue<WebhookDeliveryJobData>(WEBHOOK_QUEUE_NAME, {
      connection: this.redis.getConnectionOptions(),
      defaultJobOptions: {
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });
  }

  async enqueueDelivery(deliveryId: string, delayMs = 0): Promise<void> {
    await this.queue.add(
      'deliver-webhook',
      { deliveryId },
      {
        delay: delayMs,
        jobId: `${deliveryId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      },
    );
  }

  async getQueueCounts() {
    return this.queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed');
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
