import { DeliveryStatus } from '@prisma/client';
import { EventsService } from './events.service';

describe('EventsService', () => {
  const mockPrisma = {
    webhookEvent: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    webhookEndpoint: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    deliveryAttempt: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockQueueService = {
    enqueueDelivery: jest.fn(),
    getQueueCounts: jest.fn(),
  };

  let service: EventsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new EventsService(mockPrisma as any, mockQueueService as any);
  });

  it('deduplicates events when idempotencyKey already exists', async () => {
    mockPrisma.webhookEvent.findUnique.mockResolvedValue({
      id: 'evt_existing',
      deliveries: [{ id: 'del_1' }, { id: 'del_2' }],
    });

    const result = await service.ingestEvent('user_1', {
      eventType: 'order.created',
      payload: { id: 1 },
      idempotencyKey: 'idem_123',
    });

    expect(result).toEqual({
      deduplicated: true,
      eventId: 'evt_existing',
      deliveriesQueued: 2,
    });
    expect(mockPrisma.webhookEvent.create).not.toHaveBeenCalled();
    expect(mockQueueService.enqueueDelivery).not.toHaveBeenCalled();
  });

  it('creates delivery attempts and enqueues jobs for matching endpoints', async () => {
    mockPrisma.webhookEvent.findUnique.mockResolvedValue(null);
    mockPrisma.webhookEndpoint.findMany.mockResolvedValue([
      { id: 'ep_1', maxRetries: 5 },
      { id: 'ep_2', maxRetries: 3 },
    ]);
    mockPrisma.webhookEvent.create.mockResolvedValue({ id: 'evt_new' });
    mockPrisma.deliveryAttempt.create
      .mockResolvedValueOnce({ id: 'del_a' })
      .mockResolvedValueOnce({ id: 'del_b' });

    const result = await service.ingestEvent('user_1', {
      eventType: 'order.created',
      payload: { orderId: 'ord_99' },
      idempotencyKey: 'idem_99',
    });

    expect(result).toEqual({
      deduplicated: false,
      eventId: 'evt_new',
      deliveriesQueued: 2,
    });
    expect(mockQueueService.enqueueDelivery).toHaveBeenCalledTimes(2);
    expect(mockQueueService.enqueueDelivery).toHaveBeenCalledWith('del_a');
    expect(mockQueueService.enqueueDelivery).toHaveBeenCalledWith('del_b');
  });

  it('replays a DEAD_LETTER delivery back to PENDING and enqueues it', async () => {
    mockPrisma.deliveryAttempt.findFirst.mockResolvedValue({
      id: 'del_dead',
      status: DeliveryStatus.DEAD_LETTER,
    });
    mockPrisma.deliveryAttempt.update.mockResolvedValue({
      id: 'del_dead',
      status: DeliveryStatus.PENDING,
      attemptCount: 0,
    });

    const res = await service.replayDelivery('user_1', 'del_dead');

    expect(res.delivery.status).toBe(DeliveryStatus.PENDING);
    expect(mockQueueService.enqueueDelivery).toHaveBeenCalledWith('del_dead');
  });
});
