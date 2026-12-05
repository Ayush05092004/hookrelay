import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DeliveryStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { IngestEventDto } from './dto/ingest-event.dto';

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
  ) {}

  async ingestEvent(userId: string, dto: IngestEventDto) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.webhookEvent.findUnique({
        where: {
          userId_idempotencyKey: {
            userId,
            idempotencyKey: dto.idempotencyKey,
          },
        },
        include: { deliveries: true },
      });
      if (existing) {
        return {
          deduplicated: true,
          eventId: existing.id,
          deliveriesQueued: existing.deliveries.length,
        };
      }
    }

    const matchingEndpoints = await this.prisma.webhookEndpoint.findMany({
      where: {
        userId,
        isActive: true,
        OR: [
          { eventTypes: { has: dto.eventType } },
          { eventTypes: { has: '*' } },
        ],
      },
    });

    const event = await this.prisma.webhookEvent.create({
      data: {
        userId,
        eventType: dto.eventType,
        payload: dto.payload as Prisma.InputJsonValue,
        idempotencyKey: dto.idempotencyKey,
      },
    });

    const deliveries = await Promise.all(
      matchingEndpoints.map((endpoint) =>
        this.prisma.deliveryAttempt.create({
          data: {
            eventId: event.id,
            endpointId: endpoint.id,
            status: DeliveryStatus.PENDING,
            maxAttempts: endpoint.maxRetries,
          },
        }),
      ),
    );

    await Promise.all(
      deliveries.map((delivery) => this.queueService.enqueueDelivery(delivery.id)),
    );

    return {
      deduplicated: false,
      eventId: event.id,
      deliveriesQueued: deliveries.length,
    };
  }

  async listDeliveries(
    userId: string,
    status?: DeliveryStatus,
    endpointId?: string,
    limit = 50,
  ) {
    return this.prisma.deliveryAttempt.findMany({
      where: {
        endpoint: { userId },
        ...(status ? { status } : {}),
        ...(endpointId ? { endpointId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
      include: {
        event: {
          select: { id: true, eventType: true, payload: true, idempotencyKey: true, createdAt: true },
        },
        endpoint: {
          select: { id: true, url: true, description: true },
        },
      },
    });
  }

  async getDeliveryDetails(userId: string, deliveryId: string) {
    const delivery = await this.prisma.deliveryAttempt.findFirst({
      where: {
        id: deliveryId,
        endpoint: { userId },
      },
      include: {
        event: true,
        endpoint: {
          select: { id: true, url: true, description: true },
        },
        logs: {
          orderBy: { attemptNumber: 'asc' },
        },
      },
    });

    if (!delivery) {
      throw new NotFoundException('Delivery not found');
    }
    return delivery;
  }

  async replayDelivery(userId: string, deliveryId: string) {
    const delivery = await this.prisma.deliveryAttempt.findFirst({
      where: {
        id: deliveryId,
        endpoint: { userId },
      },
    });

    if (!delivery) {
      throw new NotFoundException('Delivery not found');
    }

    if (delivery.status === DeliveryStatus.PENDING) {
      throw new BadRequestException('Delivery is already pending');
    }

    const updated = await this.prisma.deliveryAttempt.update({
      where: { id: delivery.id },
      data: {
        status: DeliveryStatus.PENDING,
        attemptCount: 0,
        nextRetryAt: null,
        lastError: null,
      },
    });

    await this.queueService.enqueueDelivery(updated.id);
    return { message: 'Delivery re-queued from DLQ', delivery: updated };
  }

  async getMetrics(userId: string) {
    const [grouped, avgLatency, endpointCount, queueCounts] = await Promise.all([
      this.prisma.deliveryAttempt.groupBy({
        by: ['status'],
        where: { endpoint: { userId } },
        _count: { _all: true },
      }),
      this.prisma.deliveryAttempt.aggregate({
        where: { endpoint: { userId }, latencyMs: { not: null } },
        _avg: { latencyMs: true },
      }),
      this.prisma.webhookEndpoint.count({ where: { userId, isActive: true } }),
      this.queueService.getQueueCounts().catch(() => ({})),
    ]);

    const counts: Record<DeliveryStatus, number> = {
      PENDING: 0,
      DELIVERED: 0,
      RETRYING: 0,
      DEAD_LETTER: 0,
    };

    for (const row of grouped) {
      counts[row.status] = row._count._all;
    }

    const totalDeliveries =
      counts.PENDING + counts.DELIVERED + counts.RETRYING + counts.DEAD_LETTER;

    return {
      totalDeliveries,
      counts,
      avgLatencyMs: Math.round(avgLatency._avg.latencyMs ?? 0),
      activeEndpoints: endpointCount,
      queueCounts,
    };
  }
}
