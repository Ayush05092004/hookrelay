import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { generateSigningSecret } from '../common/crypto.util';
import { CreateEndpointDto, UpdateEndpointDto } from './dto/endpoint.dto';

@Injectable()
export class EndpointsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateEndpointDto) {
    return this.prisma.webhookEndpoint.create({
      data: {
        userId,
        url: dto.url,
        description: dto.description ?? '',
        eventTypes: dto.eventTypes,
        maxRetries: dto.maxRetries ?? 5,
        signingSecret: generateSigningSecret(),
      },
    });
  }

  async list(userId: string) {
    return this.prisma.webhookEndpoint.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { deliveries: true } },
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateEndpointDto) {
    await this.ensureOwnership(userId, id);
    return this.prisma.webhookEndpoint.update({
      where: { id },
      data: dto,
    });
  }

  async rotateSecret(userId: string, id: string) {
    await this.ensureOwnership(userId, id);
    return this.prisma.webhookEndpoint.update({
      where: { id },
      data: { signingSecret: generateSigningSecret() },
    });
  }

  async remove(userId: string, id: string) {
    await this.ensureOwnership(userId, id);
    return this.prisma.webhookEndpoint.delete({ where: { id } });
  }

  private async ensureOwnership(userId: string, id: string) {
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id, userId },
    });
    if (!endpoint) {
      throw new NotFoundException('Webhook endpoint not found');
    }
    return endpoint;
  }
}
