import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateEndpointDto {
  @ApiProperty({ example: 'https://httpbin.org/post' })
  @IsUrl({ require_tld: false })
  url: string;

  @ApiProperty({ example: 'Order fulfillment service', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: ['order.created', 'payment.succeeded'] })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  eventTypes: string[];

  @ApiProperty({ example: 5, required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxRetries?: number;
}

export class UpdateEndpointDto {
  @IsOptional()
  @IsUrl({ require_tld: false })
  url?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  eventTypes?: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxRetries?: number;
}
