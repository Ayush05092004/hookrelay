import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { EndpointsService } from './endpoints.service';
import { CreateEndpointDto, UpdateEndpointDto } from './dto/endpoint.dto';

@ApiTags('Webhook Endpoints')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('endpoints')
export class EndpointsController {
  constructor(private readonly endpointsService: EndpointsService) {}

  @Post()
  @ApiOperation({ summary: 'Register a new webhook endpoint' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateEndpointDto) {
    return this.endpointsService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all webhook endpoints' })
  list(@CurrentUser() user: AuthUser) {
    return this.endpointsService.list(user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update webhook endpoint settings' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateEndpointDto,
  ) {
    return this.endpointsService.update(user.id, id, dto);
  }

  @Post(':id/rotate-secret')
  @ApiOperation({ summary: 'Rotate HMAC signing secret for an endpoint' })
  rotateSecret(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.endpointsService.rotateSecret(user.id, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a webhook endpoint' })
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.endpointsService.remove(user.id, id);
  }
}
