import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DeliveryStatus } from '@prisma/client';
import { Job, Worker } from 'bullmq';
import { computeBackoffMs, signWebhookPayload } from '../common/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { WEBHOOK_QUEUE_NAME, WebhookDeliveryJobData } from './queue.constants';
import { QueueService } from './queue.service';

@Injectable()
export class WebhookProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhookProcessor.name);
  private worker: Worker<WebhookDeliveryJobData>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queueService: QueueService,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<WebhookDeliveryJobData>(
      WEBHOOK_QUEUE_NAME,
      async (job: Job<WebhookDeliveryJobData>) => {
        await this.processDelivery(job.data.deliveryId);
      },
      {
        connection: this.redis.getConnectionOptions(),
        concurrency: 10,
      },
    );

    this.worker.on('failed', (job, err) => {
      this.logger.error(`Job ${job?.id} threw unexpected error: ${err.message}`);
    });
  }

  async processDelivery(deliveryId: string): Promise<void> {
    const delivery = await this.prisma.deliveryAttempt.findUnique({
      where: { id: deliveryId },
      include: {
        event: true,
        endpoint: true,
      },
    });

    if (!delivery || !delivery.endpoint.isActive) {
      return;
    }

    const attemptNumber = delivery.attemptCount + 1;
    const payloadJson = JSON.stringify({
      id: delivery.event.id,
      type: delivery.event.eventType,
      createdAt: delivery.event.createdAt.toISOString(),
      data: delivery.event.payload,
    });

    const timestampSec = Math.floor(Date.now() / 1000);
    const signature = signWebhookPayload(
      delivery.endpoint.signingSecret,
      timestampSec,
      payloadJson,
    );

    const startedAt = Date.now();
    let statusCode: number | null = null;
    let responseSnippet: string | null = null;
    let errorMessage: string | null = null;
    let succeeded = false;

    try {
      const response = await fetch(delivery.endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'HookRelay-Dispatcher/1.0',
          'X-HookRelay-Event': delivery.event.eventType,
          'X-HookRelay-Delivery-Id': delivery.id,
          'X-HookRelay-Signature': signature,
        },
        body: payloadJson,
        signal: AbortSignal.timeout(10000),
      });

      statusCode = response.status;
      const rawBody = await response.text();
      responseSnippet = rawBody.slice(0, 500);
      succeeded = response.ok;
      if (!succeeded) {
        errorMessage = `Endpoint returned HTTP ${statusCode}`;
      }
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Network error';
    }

    const latencyMs = Date.now() - startedAt;

    await this.prisma.deliveryLog.create({
      data: {
        deliveryId: delivery.id,
        attemptNumber,
        statusCode,
        latencyMs,
        errorMessage,
        responseSnippet,
      },
    });

    if (succeeded) {
      await this.prisma.deliveryAttempt.update({
        where: { id: delivery.id },
        data: {
          status: DeliveryStatus.DELIVERED,
          attemptCount: attemptNumber,
          lastStatusCode: statusCode,
          lastResponseBody: responseSnippet,
          lastError: null,
          latencyMs,
          nextRetryAt: null,
          deliveredAt: new Date(),
        },
      });
      return;
    }

    if (attemptNumber < delivery.maxAttempts) {
      const delayMs = computeBackoffMs(attemptNumber);
      const nextRetryAt = new Date(Date.now() + delayMs);

      await this.prisma.deliveryAttempt.update({
        where: { id: delivery.id },
        data: {
          status: DeliveryStatus.RETRYING,
          attemptCount: attemptNumber,
          lastStatusCode: statusCode,
          lastResponseBody: responseSnippet,
          lastError: errorMessage,
          latencyMs,
          nextRetryAt,
        },
      });

      await this.queueService.enqueueDelivery(delivery.id, delayMs);
    } else {
      await this.prisma.deliveryAttempt.update({
        where: { id: delivery.id },
        data: {
          status: DeliveryStatus.DEAD_LETTER,
          attemptCount: attemptNumber,
          lastStatusCode: statusCode,
          lastResponseBody: responseSnippet,
          lastError: errorMessage,
          latencyMs,
          nextRetryAt: null,
        },
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
  }
}
