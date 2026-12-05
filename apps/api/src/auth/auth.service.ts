import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto } from './dto/auth.dto';
import { generateSigningSecret } from '../common/crypto.util';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email.toLowerCase(),
        passwordHash,
      },
    });

    return this.buildAuthResponse(user);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.buildAuthResponse(user);
  }

  /**
   * 1-click demo workspace login for recruiters and reviewers.
   */
  async demoLogin() {
    const demoEmail = 'demo@hookrelay.dev';
    let user = await this.prisma.user.findUnique({
      where: { email: demoEmail },
    });

    if (!user) {
      const passwordHash = await bcrypt.hash('DemoPass123!', 10);
      user = await this.prisma.user.create({
        data: {
          name: 'Demo Workspace',
          email: demoEmail,
          passwordHash,
          endpoints: {
            create: [
              {
                url: 'https://httpbin.org/post',
                description: 'Healthy Echo Receiver (200 OK)',
                signingSecret: generateSigningSecret(),
                eventTypes: ['order.created', 'payment.succeeded'],
                maxRetries: 5,
              },
              {
                url: 'https://httpbin.org/status/500',
                description: 'Failing Receiver (Triggers Backoff + DLQ)',
                signingSecret: generateSigningSecret(),
                eventTypes: ['payment.failed', 'order.created'],
                maxRetries: 3,
              },
            ],
          },
        },
      });
    }

    return this.buildAuthResponse(user);
  }

  private buildAuthResponse(user: { id: string; email: string; name: string }) {
    const token = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      name: user.name,
    });
    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
    };
  }
}
