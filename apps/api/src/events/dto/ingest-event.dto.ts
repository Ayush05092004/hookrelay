import { IsObject, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class IngestEventDto {
  @ApiProperty({ example: 'order.created' })
  @IsString()
  @MinLength(2)
  eventType: string;

  @ApiProperty({ example: { orderId: 'ord_1024', amount: 1499, currency: 'INR' } })
  @IsObject()
  payload: Record<string, unknown>;

  @ApiProperty({ example: 'idem_ord_1024_v1', required: false })
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
