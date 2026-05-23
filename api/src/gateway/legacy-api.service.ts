import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Put,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server } from 'socket.io';
import * as jwt from 'jsonwebtoken';
import { AppDataService } from './app-data.service';


export type JwtPayload = {
  id: number;
  role?: string;
  email?: string;
};

export function requireJwtSecret() {
  const secret = String(process.env.JWT_SECRET || '').trim();
  if (!secret) throw new UnauthorizedException('Server misconfigured (JWT_SECRET missing).');
  return secret;
}

export function readBearerToken(req: any) {
  const header = String(req?.headers?.authorization || req?.headers?.Authorization || '').trim();
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1] || '';
}

export function requireAuthUser(req: any): JwtPayload {
  const token = readBearerToken(req);
  if (!token) throw new UnauthorizedException('Missing Authorization Bearer token.');
  const secret = requireJwtSecret();
  const payload = jwt.verify(token, secret) as any;
  const id = Number(payload?.id);
  if (!Number.isFinite(id)) throw new UnauthorizedException('Invalid token.');
  return { id, role: payload?.role, email: payload?.email };
}

export function signAuthToken(payload: JwtPayload) {
  const secret = requireJwtSecret();
  return jwt.sign(
    {
      id: payload.id,
      role: payload.role || 'user',
      email: payload.email || undefined,
    },
    secret,
    { expiresIn: '7d' },
  );
}

// ---------------------------------------------------------------------------
// Realtime gateway (formerly realtime.gateway.ts)
// ---------------------------------------------------------------------------

@WebSocketGateway({
  cors: { origin: '*', credentials: true },
})
export class RealtimeGateway {
  @WebSocketServer()
  server!: Server;

  emitUsersChanged(payload: any = { at: Date.now() }) {
    this.server?.emit('users:changed', payload);
  }
  emitVehicleChanged(payload: any = { at: Date.now() }) {
    this.server?.emit('vehicle:changed', payload);
  }
  emitTicketChanged(payload: any = { at: Date.now() }) {
    this.server?.emit('ticket:changed', payload);
  }
  emitPaymentChanged(payload: any = { at: Date.now() }) {
    this.server?.emit('payment:changed', payload);
  }
  emitDashboardChanged(payload: any = { at: Date.now() }) {
    this.server?.emit('dashboard:changed', payload);
  }
}

// ---------------------------------------------------------------------------
// Auth controller (formerly auth.controller.ts)
// ---------------------------------------------------------------------------

@ApiTags('Auth')
@Controller('api/auth')
export class AuthController {
  constructor(private readonly data: AppDataService) {}

  @Post('register')
  @ApiOperation({ summary: 'Register a new user' })
  async register(
    @Body()
    body: {
      user_email: string;
      user_password: string;
      user_first_name: string;
      user_last_name: string;
      user_phone: string;
    },
  ) {
    const user = await this.data.register(body);
    const token = signAuthToken({ id: user.id, role: user.role, email: user.user_email });
    return { message: 'Registration successful.', token, user };
  }

  @Post('login')
  @ApiOperation({ summary: 'Login; returns JWT' })
  async login(@Body() body: { user_email: string; user_password: string }) {
    const result = await this.data.login(body);
    const user = (result as any)?.user;
    const token = signAuthToken({ id: user.id, role: user.role, email: user.user_email });
    return { message: 'Login successful.', token, user };
  }
}

// ---------------------------------------------------------------------------
// Dashboard controller (formerly dashboard.controller.ts)
// ---------------------------------------------------------------------------

@ApiTags('Dashboard')
@ApiBearerAuth('JWT')
@Controller('api/dashboard')
export class DashboardController {
  constructor(private readonly data: AppDataService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Dashboard summary payload for the UI' })
  async summary(@Req() req: any) {
    const actor = requireAuthUser(req);
    const accountRow = await this.data.getDb().query(
      `SELECT id, user_email, user_first_name, user_last_name, user_phone, role, account_balance FROM "User" WHERE id=$1`,
      [actor.id],
    );
    const account = accountRow.rows[0] || null;

    const kpis = {
      vehicles_searched_today: 0,
      paid_today_count: 0,
      paid_today_amount: 0,
      total_vehicles: 0,
    };

    const totalRes = await this.data.getDb().query(`SELECT COUNT(*)::text AS total FROM "Vehicle"`);
    kpis.total_vehicles = Number(totalRes.rows[0]?.total || 0);

    // Optional tables may or may not exist in your DB; keep UI working regardless.
    const safeRows = async (sql: string, params: any[] = []) => {
      try {
        return (await this.data.getDb().query(sql, params)).rows;
      } catch {
        return [];
      }
    };

    const own_recent_searches = await safeRows(
      `SELECT * FROM "Search" WHERE user_id=$1 ORDER BY searched_at DESC LIMIT 25`,
      [actor.id],
    );
    const own_recent_payments = await safeRows(
      `SELECT p.*, t.ticket_status, t.ticket_amount, t.ticket_description, v.plate_number, v.vehicle_id
       FROM "Payment" p
       JOIN "Ticket" t ON t.ticket_id = p.ticket_id
       JOIN "Vehicle" v ON v.vehicle_id = t.vehicle_id
       WHERE p.user_id=$1
       ORDER BY p.payment_created_at DESC
       LIMIT 25`,
      [actor.id],
    );

    const all_vehicles_searched =
      account && ['admin', 'sub_admin'].includes(String(account.role || '').toLowerCase())
        ? await safeRows(
            `SELECT vehicle_id, plate_number, vehicle_make AS make, vehicle_color AS color, vehicle_year AS year FROM "Vehicle" ORDER BY vehicle_id DESC LIMIT 200`,
          )
        : [];

    const admin_actions_enabled =
      account && ['admin', 'sub_admin'].includes(String(account.role || '').toLowerCase());

    if (admin_actions_enabled) {
      const globalPaid = await safeRows(
        `SELECT COUNT(*)::text AS c, COALESCE(SUM(payment_amount), 0)::text AS amt
         FROM "Payment"
         WHERE LOWER(TRIM(COALESCE(payment_status, ''))) = 'completed'
           AND (payment_created_at::date = CURRENT_DATE OR payment_completed_at::date = CURRENT_DATE)`,
      );
      if (globalPaid[0]) {
        kpis.paid_today_count = Number(globalPaid[0].c || 0);
        kpis.paid_today_amount = Number(globalPaid[0].amt || 0);
      }
    } else {
      const ownPaid = await safeRows(
        `SELECT COUNT(*)::text AS c, COALESCE(SUM(payment_amount), 0)::text AS amt
         FROM "Payment"
         WHERE LOWER(TRIM(COALESCE(payment_status, ''))) = 'completed'
           AND user_id = $1
           AND (payment_created_at::date = CURRENT_DATE OR payment_completed_at::date = CURRENT_DATE)`,
        [actor.id],
      );
      if (ownPaid[0]) {
        kpis.paid_today_count = Number(ownPaid[0].c || 0);
        kpis.paid_today_amount = Number(ownPaid[0].amt || 0);
      }
    }

    return {
      account,
      admin_actions_enabled,
      kpis,
      own_recent_searches,
      own_recent_payments,
      all_vehicles_searched,
    };
  }
}

// ---------------------------------------------------------------------------
// Vehicles controller (formerly vehicles.controller.ts)
// ---------------------------------------------------------------------------

@ApiTags('Vehicles')
@ApiBearerAuth('JWT')
@Controller('api/vehicles')
export class VehiclesController {
  constructor(
    private readonly data: AppDataService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Get('search')
  @ApiOperation({ summary: 'Search vehicle by plate (Bearer token required)' })
  async search(@Query('plate') plate: string, @Req() req: any) {
    const actor = requireAuthUser(req);
    const result = await this.data.searchVehicleByPlate(plate, actor);
    this.realtime.emitDashboardChanged();
    return result;
  }

  @Post('normalize-plate')
  @ApiOperation({ summary: 'Normalize plate text from OCR' })
  async normalize(@Body() body: { rawText?: string; value?: string }, @Req() req: any) {
    requireAuthUser(req);
    return this.data.normalizePlateFromText(body);
  }

  @Post()
  @ApiOperation({ summary: 'Create vehicle' })
  async create(@Body() body: Record<string, any>, @Req() req: any) {
    const actor = requireAuthUser(req);
    const created = await this.data.createVehicle(body, actor);
    this.realtime.emitVehicleChanged({ vehicle_id: created?.vehicle_id });
    this.realtime.emitDashboardChanged();
    return created;
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update vehicle by id' })
  async update(@Req() req: any, @Body() body: Record<string, any>) {
    const actor = requireAuthUser(req);
    const id = Number(req.params.id);
    const updated = await this.data.updateVehicle(id, body, actor);
    this.realtime.emitVehicleChanged({ vehicle_id: updated?.vehicle_id ?? id });
    this.realtime.emitDashboardChanged();
    return updated;
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete vehicle by id' })
  async remove(@Req() req: any) {
    const actor = requireAuthUser(req);
    const id = Number(req.params.id);
    await this.data.removeVehicle(id, actor);
    this.realtime.emitVehicleChanged({ vehicle_id: id });
    this.realtime.emitDashboardChanged();
    return { success: true };
  }

  @Get('admin/by-owner')
  @ApiOperation({ summary: 'Admin: search vehicles by owner name' })
  async byOwner(@Query('name') name: string, @Req() req: any) {
    const actor = requireAuthUser(req);
    return this.data.searchVehiclesByOwner(name, actor);
  }
}

// ---------------------------------------------------------------------------
// Tickets controller (formerly tickets.controller.ts)
// ---------------------------------------------------------------------------

@ApiTags('Tickets')
@ApiBearerAuth('JWT')
@Controller('api/tickets')
export class TicketsController {
  constructor(
    private readonly data: AppDataService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create ticket (admin)' })
  async create(@Body() body: Record<string, any>, @Req() req: any) {
    const actor = requireAuthUser(req);
    const created = await this.data.createTicket(body, actor);
    this.realtime.emitTicketChanged({ ticket_id: created?.ticket_id });
    this.realtime.emitDashboardChanged();
    return created;
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete ticket by id (admin)' })
  async remove(@Req() req: any) {
    const actor = requireAuthUser(req);
    const id = Number(req.params.id);
    await this.data.removeTicket(id, actor);
    this.realtime.emitTicketChanged({ ticket_id: id });
    this.realtime.emitDashboardChanged();
    return { success: true };
  }
}

// ---------------------------------------------------------------------------
// Payments controller (formerly payments.controller.ts)
// ---------------------------------------------------------------------------

@ApiTags('Payments')
@ApiBearerAuth('JWT')
@Controller('api/payments')
export class PaymentsController {
  constructor(
    private readonly data: AppDataService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Post('tickets/:ticketId/pay')
  @ApiOperation({ summary: 'Pay for a ticket from account balance' })
  async pay(@Req() req: any, @Body() body: { method?: string; currency?: string }) {
    const actor = requireAuthUser(req);
    const ticketId = Number(req.params.ticketId);
    const result = await this.data.payTicket(actor.id, ticketId, body || {});
    this.realtime.emitPaymentChanged({ ticket_id: ticketId });
    this.realtime.emitTicketChanged({ ticket_id: ticketId });
    this.realtime.emitDashboardChanged();
    return result;
  }
}
