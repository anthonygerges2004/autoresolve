import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppDataService } from '../gateway/app-data.service';
import { RealtimeGateway, requireAuthUser } from '../gateway/legacy-api.service';

@ApiTags('Users')
@ApiBearerAuth('JWT')
@Controller('api/users')
export class UsersController {
  constructor(
    private readonly data: AppDataService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Get('call-admin-target')
  @ApiOperation({
    summary: 'Admin user id for video call (any authenticated user)',
    description:
      'Returns one **admin** user id to ring for WebRTC, chosen **at random** among all users with role `admin`. Regular users cannot list GET /api/users; use this when `VITE_ADMIN_USER_ID` is unset.',
  })
  getCallAdminTarget(@Req() req: any) {
    requireAuthUser(req);
    return this.data.getAdminUserIdForCall();
  }

  @Get()
  @ApiOperation({ summary: 'List users (admin)' })
  findAll(@Req() req: any) {
    const actor = requireAuthUser(req);
    return this.data.listUsers(actor);
  }

  @Post()
  @ApiOperation({ summary: 'Create user (admin)' })
  async create(@Body() body: any, @Req() req: any) {
    const actor = requireAuthUser(req);
    const created = await this.data.createUser(actor, body);
    this.realtime.emitUsersChanged({ id: created?.id });
    this.realtime.emitDashboardChanged();
    return created;
  }

  @Post(':id/balance')
  @ApiOperation({ summary: 'Add balance to user (admin)' })
  async addBalance(@Req() req: any, @Body() body: { amount: number }) {
    const actor = requireAuthUser(req);
    const id = Number(req.params.id);
    const updated = await this.data.addUserBalance(actor, id, Number(body?.amount));
    this.realtime.emitUsersChanged({ id });
    this.realtime.emitDashboardChanged();
    return updated;
  }

  @Post(':id/balance/remove')
  @ApiOperation({ summary: 'Remove balance from user (admin)' })
  async removeBalance(@Req() req: any, @Body() body: { amount: number }) {
    const actor = requireAuthUser(req);
    const id = Number(req.params.id);
    const updated = await this.data.removeUserBalance(actor, id, Number(body?.amount));
    this.realtime.emitUsersChanged({ id });
    this.realtime.emitDashboardChanged();
    return updated;
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete user (admin)' })
  async remove(@Req() req: any) {
    const actor = requireAuthUser(req);
    const id = Number(req.params.id);
    const result = await this.data.removeUser(actor, id);
    this.realtime.emitUsersChanged({ id });
    this.realtime.emitDashboardChanged();
    return result;
  }
}
