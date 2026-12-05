import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { DeliveryStatus } from '@prisma/client';
import { ApiKeyGuard } from '../api-keys/api-key.guard';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { IngestEventDto } from './dto/ingest-event.dto';
import { EventsService } from './events.service';

@ApiTags('Events & Deliveries')
@Controller()
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post('events/ingest')
  @UseGuards(ApiKeyGuard)
  @ApiHeader({ name: 'x-api-key', required: true })
  @ApiOperation({ summary: 'Ingest a webhook event via API Key (rate-limited)' })
  ingest(@CurrentUser() user: AuthUser, @Body() dto: IngestEventDto) {
    return this.eventsService.ingestEvent(user.id, dto);
  }

  @Post('events/test-dispatch')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dispatch a test event from the dashboard' })
  testDispatch(@CurrentUser() user: AuthUser, @Body() dto: IngestEventDto) {
    return this.eventsService.ingestEvent(user.id, dto);
  }

  @Get('deliveries')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiQuery({ name: 'status', enum: DeliveryStatus, required: false })
  @ApiQuery({ name: 'endpointId', required: false })
  @ApiOperation({ summary: 'List webhook delivery attempts' })
  listDeliveries(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: DeliveryStatus,
    @Query('endpointId') endpointId?: string,
  ) {
    return this.eventsService.listDeliveries(user.id, status, endpointId);
  }

  @Get('deliveries/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get detailed delivery logs and retry history' })
  getDelivery(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.eventsService.getDeliveryDetails(user.id, id);
  }

  @Post('deliveries/:id/replay')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Replay a failed or Dead-Letter delivery' })
  replayDelivery(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.eventsService.replayDelivery(user.id, id);
  }

  @Get('metrics')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get delivery and queue observability metrics' })
  getMetrics(@CurrentUser() user: AuthUser) {
    return this.eventsService.getMetrics(user.id);
  }
}
