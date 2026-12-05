import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { generateApiKey } from '../common/crypto.util';
import { CreateApiKeyDto } from './dto/create-api-key.dto';

@Injectable()
export class ApiKeysService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateApiKeyDto) {
    const { rawKey, prefix, hash } = generateApiKey();
    const record = await this.prisma.apiKey.create({
      data: {
        userId,
        name: dto.name,
        keyPrefix: prefix,
        keyHash: hash,
        rateLimitPerMin: dto.rateLimitPerMin ?? 60,
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        rateLimitPerMin: true,
        isActive: true,
        createdAt: true,
      },
    });

    // Raw key is returned only once at creation time
    return { ...record, rawKey };
  }

  async list(userId: string) {
    return this.prisma.apiKey.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        rateLimitPerMin: true,
        isActive: true,
        lastUsedAt: true,
        createdAt: true,
      },
    });
  }

  async revoke(userId: string, id: string) {
    const existing = await this.prisma.apiKey.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('API key not found');
    }

    return this.prisma.apiKey.update({
      where: { id },
      data: { isActive: false },
      select: { id: true, isActive: true },
    });
  }
}
