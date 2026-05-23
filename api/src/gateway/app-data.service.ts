import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { DatabaseService } from '../database/database.service';
import { UserEntity } from '../database/entities/user.entity';
import { VehicleEntity } from '../database/entities/vehicle.entity';

type RequestUser = {
  id: number;
  role?: string;
  email?: string;
};

@Injectable()
export class AppDataService {
  constructor(
    private readonly db: DatabaseService,
    @InjectRepository(UserEntity) private readonly usersRepo: Repository<UserEntity>,
    @InjectRepository(VehicleEntity) private readonly vehiclesRepo: Repository<VehicleEntity>,
  ) {}

  getDb() {
    return this.db;
  }

  private roleOf(role: unknown) {
    return String(role || 'user')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
  }

  private isAdminRole(role: unknown) {
    return this.roleOf(role) === 'admin';
  }

  private isSubAdminRole(role: unknown) {
    return this.roleOf(role) === 'sub_admin';
  }

  private isPrivilegedRole(role: unknown) {
    const normalized = this.roleOf(role);
    return normalized === 'admin' || normalized === 'sub_admin';
  }

  private assertPrivileged(actor: RequestUser) {
    const email = String(actor.email || '').trim().toLowerCase();
    const role = actor.role;
    const primaryAdminEmail = String(process.env.PRIMARY_ADMIN_EMAIL || 'anthonygerges9@gmail.com')
      .trim()
      .toLowerCase();
    if (email !== primaryAdminEmail && !this.isPrivilegedRole(role)) {
      throw new ForbiddenException('Admin access required.');
    }
  }

  private assertSubAdminTarget(actor: RequestUser, targetRole: unknown, action: string) {
    if (this.isSubAdminRole(actor.role) && this.roleOf(targetRole) !== 'user') {
      throw new ForbiddenException(`Sub-admin can only ${action} for user accounts.`);
    }
  }

  private normalizeOptionalYear(value: unknown) {
    if (value === undefined || value === null || value === '') return null;
    const year = Number(value);
    if (!Number.isFinite(year) || year < 1886 || year > 2100) {
      throw new BadRequestException('Vehicle year must be between 1886 and 2026.');
    }
    return year;
  }

  // auth
  async register(input: {
    user_email: string;
    user_password: string;
    user_first_name: string;
    user_last_name: string;
    user_phone: string;
  }) {
    const email = String(input.user_email || '').trim().toLowerCase();
    const existing = await this.db.query(`SELECT id FROM "User" WHERE LOWER(user_email)=LOWER($1)`, [email]);
    if (existing.rows[0]) throw new ConflictException('Email already registered');
    const hash = await bcrypt.hash(input.user_password, 10);
    const row = await this.db.query(
      `INSERT INTO "User" (user_email,user_password,user_first_name,user_last_name,user_phone,role,account_balance)
       VALUES ($1,$2,$3,$4,$5,'user',0)
       RETURNING id, user_email, user_first_name, user_last_name, user_phone, role, account_balance, created_at`,
      [email, hash, input.user_first_name, input.user_last_name, input.user_phone],
    );
    return row.rows[0];
  }

  async login(input: { user_email: string; user_password: string }) {
    const email = String(input.user_email || '').trim().toLowerCase();
    const row = await this.db.query(`SELECT * FROM "User" WHERE LOWER(user_email)=LOWER($1)`, [email]);
    const user = row.rows[0];
    if (!user) throw new UnauthorizedException('Invalid email or password.');
    const ok = await bcrypt.compare(input.user_password, String(user.user_password || ''));
    if (!ok) throw new UnauthorizedException('Invalid email or password.');
    return {
      authenticated: true,
      user: {
        id: user.id,
        user_email: user.user_email,
        user_first_name: user.user_first_name,
        user_last_name: user.user_last_name,
        user_phone: user.user_phone,
        role: user.role,
        account_balance: user.account_balance,
      },
    };
  }

  // users
  async listUsers(actor: RequestUser) {
    this.assertPrivileged(actor);
    const r = await this.db.query(
      `SELECT id, user_email, user_first_name, user_last_name, user_phone, role, account_balance, created_at
       FROM "User" ORDER BY id ASC`,
    );
    return r.rows;
  }

  /**
   * Resolve an admin user id for WebRTC “call admin”.
   * Regular users cannot call GET /api/users; this endpoint is allowed for any authenticated account.
   */
  async getAdminUserIdForCall() {
    const r = await this.db.query(
      `SELECT id FROM "User" WHERE LOWER(TRIM(role)) = 'admin' ORDER BY random() LIMIT 1`,
    );
    if (r.rows[0]?.id == null) {
      throw new NotFoundException('No admin user exists for video calls.');
    }
    return { adminUserId: Number(r.rows[0].id) };
  }

  async createUser(
    actor: RequestUser,
    input: {
      user_email: string;
      user_password?: string;
      user_first_name: string;
      user_last_name: string;
      user_phone: string;
      role?: string;
    },
  ) {
    this.assertPrivileged(actor);
    const email = String(input.user_email || '').trim().toLowerCase();
    const existing = await this.db.query(`SELECT id FROM "User" WHERE LOWER(user_email)=LOWER($1)`, [email]);
    if (existing.rows[0]) throw new ConflictException('Email already registered.');
    const hash = await bcrypt.hash(input.user_password || 'password123', 10);
    const requested = ['user', 'admin', 'sub_admin'].includes(this.roleOf(input.role)) ? this.roleOf(input.role) : 'user';
    if (this.isSubAdminRole(actor.role) && requested !== 'user') {
      throw new ForbiddenException('Sub-admin can only create accounts with the "user" role.');
    }
    const role = this.isSubAdminRole(actor.role) ? 'user' : requested;
    const r = await this.db.query(
      `INSERT INTO "User" (user_email,user_password,user_first_name,user_last_name,user_phone,role,account_balance)
       VALUES ($1,$2,$3,$4,$5,$6,0)
       RETURNING id, user_email, user_first_name, user_last_name, user_phone, role, account_balance, created_at`,
      [email, hash, input.user_first_name, input.user_last_name, input.user_phone, role],
    );
    return r.rows[0];
  }

  async addUserBalance(actor: RequestUser, id: number, amount: number) {
    this.assertPrivileged(actor);
    const target = await this.db.query(`SELECT role FROM "User" WHERE id = $1`, [id]);
    if (!target.rows[0]) throw new NotFoundException('User not found.');
    this.assertSubAdminTarget(actor, target.rows[0].role, 'add balance');
    const r = await this.db.query(
      `UPDATE "User" SET account_balance = account_balance + $1 WHERE id = $2
       RETURNING id, user_email, user_first_name, user_last_name, user_phone, role, account_balance, created_at`,
      [amount, id],
    );
    return r.rows[0];
  }

  async removeUserBalance(actor: RequestUser, id: number, amount: number) {
    this.assertPrivileged(actor);
    const target = await this.db.query(`SELECT role, account_balance FROM "User" WHERE id = $1`, [id]);
    if (!target.rows[0]) throw new NotFoundException('User not found.');
    this.assertSubAdminTarget(actor, target.rows[0].role, 'remove balance');
    if (Number(target.rows[0].account_balance) < amount) {
      throw new ConflictException('Insufficient balance for this deduction.');
    }
    const r = await this.db.query(
      `UPDATE "User" SET account_balance = account_balance - $1 WHERE id = $2
       RETURNING id, user_email, user_first_name, user_last_name, user_phone, role, account_balance, created_at`,
      [amount, id],
    );
    return r.rows[0];
  }

  async removeUser(actor: RequestUser, id: number) {
    this.assertPrivileged(actor);
    const target = await this.db.query(`SELECT role FROM "User" WHERE id = $1`, [id]);
    if (!target.rows[0]) throw new NotFoundException('User not found.');
    this.assertSubAdminTarget(actor, target.rows[0].role, 'remove accounts');
    const r = await this.db.query(`DELETE FROM "User" WHERE id = $1 RETURNING id`, [id]);
    if (!r.rows[0]) throw new NotFoundException('User not found.');
    return { success: true };
  }

  // vehicles
  private normalizePlate(plate: string) {
    return String(plate || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }

  private isValidPlate(plate: string) {
    // Support one or more letters prefix + 1..7 digits (e.g. A123, AB1234567).
    return /^[A-Z]+[0-9]{1,7}$/.test(plate);
  }

  private extractPlate(raw: string) {
    const upper = String(raw || '').toUpperCase();
    // 1) exact compact match, e.g. "A123456"
    const compactMatches = upper.match(/[A-Z][0-9]{1,7}/g);
    if (compactMatches?.length) return compactMatches[compactMatches.length - 1];

    // 2) tolerate separators, e.g. "A 123456", "A-123456", "A_123456"
    const separated = upper.match(/\b([A-Z])[\s\-_/]*([0-9]{1,7})\b/g);
    if (!separated?.length) return null;
    const last = separated[separated.length - 1];
    const parsed = last.match(/([A-Z])[\s\-_/]*([0-9]{1,7})/);
    if (!parsed) return null;
    return `${parsed[1]}${parsed[2]}`;
  }

  async normalizePlateFromText(body: { rawText?: string; value?: string }) {
    const extracted = this.extractPlate(String(body.rawText ?? body.value ?? ''));
    if (!extracted) throw new BadRequestException('Could not detect a valid plate from provided text.');
    const normalized = this.normalizePlate(extracted);
    if (!this.isValidPlate(normalized)) throw new BadRequestException('Could not detect a valid plate from provided text.');
    return { normalized, prefix: normalized.charAt(0), digits: normalized.slice(1) };
  }

  async findVehicleByPlateNumber(plate: string) {
    const normalizedPlate = this.normalizePlate(plate);
    const vehicleResult = await this.db.query(
      `SELECT *
       FROM "Vehicle"
       WHERE REGEXP_REPLACE(UPPER(plate_number), '[^A-Z0-9]', '', 'g') = $1`,
      [normalizedPlate],
    );
    const vehicle = vehicleResult.rows[0] || null;
    if (!vehicle) return null;
    const ticketsResult = await this.db.query(`SELECT * FROM "Ticket" WHERE vehicle_id = $1 ORDER BY ticket_issued_at DESC`, [
      vehicle.vehicle_id,
    ]);
    vehicle.tickets = ticketsResult.rows;
    return vehicle;
  }

  /** Used by dashboard "Recent plate lookups"; safe if DB role cannot CREATE. */
  private async ensureSearchHistoryTable() {
    try {
      await this.db.query(`
        CREATE TABLE IF NOT EXISTS "Search" (
          search_id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL,
          plate_number VARCHAR(64) NOT NULL,
          vehicle_id INTEGER,
          searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
    } catch {
      // Table may already exist with a different shape, or role lacks CREATE.
    }
  }

  private async recordSuccessfulPlateSearch(userId: number, plate: string, vehicleId: number) {
    await this.ensureSearchHistoryTable();
    const attempts: Array<{ sql: string; params: unknown[] }> = [
      {
        sql: `INSERT INTO "Search" (user_id, plate_number, vehicle_id, searched_at) VALUES ($1, $2, $3, NOW())`,
        params: [userId, plate, vehicleId],
      },
      {
        sql: `INSERT INTO "Search" (user_id, plate_number, searched_at) VALUES ($1, $2, NOW())`,
        params: [userId, plate],
      },
    ];
    for (const { sql, params } of attempts) {
      try {
        await this.db.query(sql, params);
        return;
      } catch (e: any) {
        const code = e?.code as string | undefined;
        if (code === '42703' || code === '42P01') continue;
        return;
      }
    }
  }

  async searchVehicleByPlate(plate: string, requester: RequestUser) {
    const normalized = this.normalizePlate(plate);
    if (!this.isValidPlate(normalized)) {
      throw new BadRequestException('Plate must start with letter(s) followed by 1 to 7 digits (example: A221234)');
    }
    const vehicle = await this.findVehicleByPlateNumber(normalized);
    if (!vehicle) throw new NotFoundException(`No vehicle found with plate number ${normalized}`);
    if (vehicle.is_locked && !this.isPrivilegedRole(requester.role)) {
      throw new ForbiddenException('This vehicle is locked. Only an administrator can view it.');
    }
    await this.recordSuccessfulPlateSearch(Number(requester.id), normalized, Number(vehicle.vehicle_id));
    return vehicle;
  }

  async listVehicles(requester: RequestUser) {
    const rows = (await this.db.query(`SELECT * FROM "Vehicle" ORDER BY vehicle_id ASC`)).rows;
    if (this.isPrivilegedRole(requester.role)) return rows;
    return rows.filter((v: { is_locked?: boolean }) => !v.is_locked);
  }

  async getVehicleById(id: number, requester: RequestUser) {
    const r = await this.db.query(`SELECT * FROM "Vehicle" WHERE vehicle_id = $1`, [id]);
    const vehicle = r.rows[0];
    if (!vehicle) throw new NotFoundException(`Vehicle with id ${id} not found`);
    if (vehicle.is_locked && !this.isPrivilegedRole(requester.role)) {
      throw new ForbiddenException('This vehicle is locked. Only an administrator can view it.');
    }
    return vehicle;
  }

  async searchVehiclesByOwner(name: string, requester: RequestUser) {
    if (!this.isPrivilegedRole(requester.role)) throw new ForbiddenException('Admin only.');
    const q = String(name || '').trim();
    if (q.length < 2) throw new BadRequestException('Owner name search must be at least 2 characters');
    const r = await this.db.query(
      `SELECT * FROM "Vehicle" WHERE vehicle_owner_name ILIKE $1 ORDER BY vehicle_owner_name ASC, vehicle_id ASC LIMIT 50`,
      [`%${q}%`],
    );
    return r.rows;
  }

  async createVehicle(data: Record<string, unknown>, requester: RequestUser) {
    const plate = this.normalizePlate(String(data.plate_number || ''));
    if (!this.isValidPlate(plate)) {
      throw new BadRequestException('Plate must start with letter(s) followed by 1 to 7 digits (example: A221234)');
    }
    const existing = await this.findVehicleByPlateNumber(plate);
    if (existing) throw new ConflictException('A vehicle with this plate number already exists');
    const owner = await this.db.query(`SELECT * FROM "User" WHERE id = $1`, [requester.id]);
    if (!owner.rows[0]) throw new NotFoundException('Owner account not found');
    const o = owner.rows[0];
    const r = await this.db.query(
      `INSERT INTO "Vehicle" (plate_number, vehicle_make, vehicle_year, vehicle_color, vehicle_registration_status, is_locked, vehicle_owner_id, vehicle_owner_name, vehicle_owner_number)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        plate,
        data.vehicle_make,
        data.vehicle_year,
        data.vehicle_color,
        data.vehicle_registration_status || 'Registered',
        Boolean(data.is_locked),
        o.id,
        String(data.vehicle_owner_name || `${o.user_first_name || ''} ${o.user_last_name || ''}`.trim() || o.user_email || 'Owner'),
        String(data.vehicle_owner_number || o.user_phone || '70000000').replace(/\D/g, ''),
      ],
    );
    return r.rows[0];
  }

  async updateVehicle(id: number, data: Record<string, unknown>, requester: RequestUser) {
    const current = await this.db.query(`SELECT * FROM "Vehicle" WHERE vehicle_id = $1`, [id]);
    if (!current.rows[0]) throw new NotFoundException(`Vehicle with id ${id} not found`);
    const v = current.rows[0];
    const isPriv = this.isPrivilegedRole(requester.role);
    const isOwner = Number(v.vehicle_owner_id) === Number(requester.id);
    if (!isPriv && !isOwner) throw new ForbiddenException('Only the owner or admin can update this vehicle');
    const nextPlate =
      data.plate_number !== undefined && data.plate_number !== null && String(data.plate_number).trim() !== ''
        ? this.normalizePlate(String(data.plate_number))
        : null;
    if (nextPlate && !this.isValidPlate(nextPlate)) {
      throw new BadRequestException('Plate must start with 1 letter then 1 to 7 digits (example: A221234).');
    }
    const nextOwnerId =
      data.vehicle_owner_id !== undefined && data.vehicle_owner_id !== null && String(data.vehicle_owner_id).trim() !== ''
        ? Number(data.vehicle_owner_id)
        : null;
    if (nextOwnerId !== null && !Number.isFinite(nextOwnerId)) {
      throw new BadRequestException('vehicle_owner_id must be a valid number.');
    }
    const nextYear = this.normalizeOptionalYear(data.vehicle_year);
    const r = await this.db.query(
      `UPDATE "Vehicle" SET
        plate_number = COALESCE($1, plate_number),
        vehicle_make = COALESCE($2, vehicle_make),
        vehicle_year = COALESCE($3, vehicle_year),
        vehicle_color = COALESCE($4, vehicle_color),
        vehicle_registration_status = COALESCE($5, vehicle_registration_status),
        is_locked = COALESCE($6, is_locked),
        vehicle_owner_id = COALESCE($7, vehicle_owner_id),
        vehicle_owner_name = COALESCE($8, vehicle_owner_name),
        vehicle_owner_number = COALESCE($9, vehicle_owner_number)
       WHERE vehicle_id = $10 RETURNING *`,
      [
        nextPlate,
        data.vehicle_make ?? null,
        nextYear,
        data.vehicle_color ?? null,
        data.vehicle_registration_status ?? null,
        typeof data.is_locked === 'boolean' ? data.is_locked : null,
        nextOwnerId,
        data.vehicle_owner_name ?? null,
        data.vehicle_owner_number ? String(data.vehicle_owner_number).replace(/\D/g, '') : null,
        id,
      ],
    );
    return r.rows[0];
  }

  /**
   * Remove dashboard search history rows tied to a vehicle. Uses per-statement savepoints so one
   * missing column does not undo a successful delete from another predicate.
   */
  private async purgeSearchHistoryForVehicleTx(
    client: { query: (text: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount: number }> },
    vehicleId: number,
    plateRaw: unknown,
  ) {
    await client.query('SAVEPOINT purge_search_vid');
    try {
      await client.query(`DELETE FROM "Search" WHERE vehicle_id = $1`, [vehicleId]);
      await client.query('RELEASE SAVEPOINT purge_search_vid');
    } catch {
      await client.query('ROLLBACK TO SAVEPOINT purge_search_vid');
    }
    const compact = this.normalizePlate(String(plateRaw || ''));
    if (!compact) return;
    await client.query('SAVEPOINT purge_search_plate');
    try {
      await client.query(
        `DELETE FROM "Search" WHERE REGEXP_REPLACE(UPPER(COALESCE(plate_number,'')), '[^A-Z0-9]', '', 'g') = $1`,
        [compact],
      );
      await client.query('RELEASE SAVEPOINT purge_search_plate');
    } catch {
      await client.query('ROLLBACK TO SAVEPOINT purge_search_plate');
    }
  }

  async removeVehicle(id: number, requester: RequestUser) {
    const current = await this.db.query(`SELECT * FROM "Vehicle" WHERE vehicle_id = $1`, [id]);
    if (!current.rows[0]) throw new NotFoundException(`Vehicle with id ${id} not found`);
    const v = current.rows[0];
    const requesterEmail = String(requester.email || '').trim().toLowerCase();
    const primaryAdminEmail = String(process.env.PRIMARY_ADMIN_EMAIL || 'anthonygerges9@gmail.com')
      .trim()
      .toLowerCase();
    const isPrimaryAdminAccount = Boolean(requesterEmail && requesterEmail === primaryAdminEmail);

    const isPriv = this.isPrivilegedRole(requester.role);
    const isOwner = Number(v.vehicle_owner_id) === Number(requester.id);
    if (!isPriv && !isOwner && !isPrimaryAdminAccount) {
      throw new ForbiddenException('Only the owner or admin can delete this vehicle');
    }
    if (this.isSubAdminRole(requester.role)) {
      const ticketCheck = await this.db.query(`SELECT 1 FROM "Ticket" WHERE vehicle_id = $1 LIMIT 1`, [id]);
      if (ticketCheck.rows[0]) {
        throw new ForbiddenException('Sub-admins can only delete vehicles that have no tickets.');
      }
    }
    const isAdmin = this.isAdminRole(requester.role) || isPrimaryAdminAccount;
    const client = await this.db.getClient();
    try {
      await client.query('BEGIN');
      await client.query(`DELETE FROM "Payment" WHERE ticket_id IN (SELECT ticket_id FROM "Ticket" WHERE vehicle_id = $1)`, [id]);
      await client.query(`DELETE FROM "Ticket" WHERE vehicle_id = $1`, [id]);
      await this.purgeSearchHistoryForVehicleTx(client, id, v.plate_number);

      const deleteVehicleOnce = async () => {
        await client.query('SAVEPOINT sp_delete_vehicle_row');
        try {
          const r = await client.query(`DELETE FROM "Vehicle" WHERE vehicle_id = $1 RETURNING vehicle_id`, [id]);
          await client.query('RELEASE SAVEPOINT sp_delete_vehicle_row');
          return r;
        } catch (e: any) {
          await client.query('ROLLBACK TO SAVEPOINT sp_delete_vehicle_row');
          throw e;
        }
      };

      let r;
      try {
        r = await deleteVehicleOnce();
      } catch (err: any) {
        if (isAdmin && err?.code === '23503') {
          await this.purgeSearchHistoryForVehicleTx(client, id, v.plate_number);
          await client.query('SAVEPOINT sp_search_null_vid');
          try {
            await client.query(`UPDATE "Search" SET vehicle_id = NULL WHERE vehicle_id = $1`, [id]);
            await client.query('RELEASE SAVEPOINT sp_search_null_vid');
          } catch {
            await client.query('ROLLBACK TO SAVEPOINT sp_search_null_vid');
          }
          await client.query(`DELETE FROM "Payment" WHERE ticket_id IN (SELECT ticket_id FROM "Ticket" WHERE vehicle_id = $1)`, [id]);
          await client.query(`DELETE FROM "Ticket" WHERE vehicle_id = $1`, [id]);
          await this.purgeSearchHistoryForVehicleTx(client, id, v.plate_number);
          r = await deleteVehicleOnce();
        } else {
          throw err;
        }
      }

      if (!r.rowCount) throw new NotFoundException(`Vehicle with id ${id} not found`);
      await client.query('COMMIT');
    } catch (error: any) {
      await client.query('ROLLBACK');
      if (error instanceof NotFoundException) throw error;
      if (error?.code === '23503') {
        throw new ConflictException('Vehicle cannot be deleted because related records still exist.');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  // tickets
  async listTickets() {
    return (await this.db.query(`SELECT * FROM "Ticket" ORDER BY ticket_id ASC`)).rows;
  }

  async getTicketById(id: number) {
    const r = await this.db.query(`SELECT * FROM "Ticket" WHERE ticket_id = $1`, [id]);
    if (!r.rows[0]) throw new NotFoundException(`Ticket with id ${id} not found`);
    return r.rows[0];
  }

  async createTicket(data: Record<string, unknown>, requester: RequestUser) {
    if (!this.isPrivilegedRole(requester.role)) throw new ForbiddenException('Admin only.');
    const v = await this.db.query(`SELECT vehicle_id FROM "Vehicle" WHERE vehicle_id = $1`, [data.vehicle_id]);
    if (!v.rows[0]) throw new NotFoundException(`Vehicle with id ${data.vehicle_id} not found`);
    const r = await this.db.query(
      `INSERT INTO "Ticket" (vehicle_id, ticket_description, ticket_location, ticket_amount, ticket_status, ticket_due_date)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [
        data.vehicle_id,
        data.ticket_description,
        data.ticket_location,
        data.ticket_amount,
        data.ticket_status || 'unpaid',
        data.ticket_due_date || null,
      ],
    );
    return r.rows[0];
  }

  async updateTicket(id: number, data: Record<string, unknown>, requester: RequestUser) {
    if (!this.isPrivilegedRole(requester.role)) throw new ForbiddenException('Admin only.');
    const r = await this.db.query(
      `UPDATE "Ticket" SET ticket_description=$1, ticket_location=$2, ticket_amount=$3, ticket_status=$4, ticket_due_date=$5
       WHERE ticket_id=$6 RETURNING *`,
      [data.ticket_description, data.ticket_location, data.ticket_amount, data.ticket_status, data.ticket_due_date, id],
    );
    if (!r.rows[0]) throw new NotFoundException(`Ticket with id ${id} not found`);
    return r.rows[0];
  }

  async removeTicket(id: number, requester: RequestUser) {
    if (!this.isPrivilegedRole(requester.role)) throw new ForbiddenException('Admin only.');
    const r = await this.db.query(`DELETE FROM "Ticket" WHERE ticket_id = $1 RETURNING ticket_id`, [id]);
    if (!r.rowCount) throw new NotFoundException(`Ticket with id ${id} not found`);
  }

  // payments
  async getMyPayments(userId: number) {
    return (
      await this.db.query(
        `SELECT p.*, t.ticket_description, t.ticket_amount, t.ticket_status
         FROM "Payment" p JOIN "Ticket" t ON t.ticket_id = p.ticket_id
         WHERE p.user_id = $1 ORDER BY p.payment_created_at DESC`,
        [userId],
      )
    ).rows;
  }

  async payTicket(userId: number, ticketId: number, body: { method?: string; currency?: string }) {
    const client = await this.db.getClient();
    try {
      await client.query('BEGIN');
      const ticket = await client.query(`SELECT * FROM "Ticket" WHERE ticket_id = $1 FOR UPDATE`, [ticketId]);
      if (!ticket.rows[0]) throw new NotFoundException(`Ticket with id ${ticketId} not found`);
      if (ticket.rows[0].ticket_status === 'paid') throw new ConflictException(`Ticket ${ticketId} is already paid`);

      const user = await client.query(`SELECT account_balance FROM "User" WHERE id = $1 FOR UPDATE`, [userId]);
      if (!user.rows[0]) throw new NotFoundException('User account not found');
      if (Number(user.rows[0].account_balance) < Number(ticket.rows[0].ticket_amount)) {
        throw new BadRequestException('Insufficient account balance');
      }

      const payment = await client.query(
        `INSERT INTO "Payment" (user_id, ticket_id, payment_amount, currency, method, payment_status, payment_created_at, payment_completed_at)
         VALUES ($1,$2,$3,$4,$5,'completed',NOW(),NOW()) RETURNING *`,
        [userId, ticketId, ticket.rows[0].ticket_amount, body.currency || 'USD', body.method || 'card'],
      );
      await client.query(`UPDATE "Ticket" SET ticket_status='paid' WHERE ticket_id = $1`, [ticketId]);
      await client.query(`UPDATE "User" SET account_balance = account_balance - $1 WHERE id = $2`, [
        ticket.rows[0].ticket_amount,
        userId,
      ]);
      const updated = await client.query(`SELECT account_balance FROM "User" WHERE id = $1`, [userId]);
      await client.query('COMMIT');
      return { ...payment.rows[0], account_balance: updated.rows[0]?.account_balance ?? 0 };
    } catch (error: any) {
      await client.query('ROLLBACK');
      if (error instanceof NotFoundException || error instanceof ConflictException || error instanceof BadRequestException) {
        throw error;
      }
      throw error;
    } finally {
      client.release();
    }
  }

  // dashboard
  async getDashboardSummary(userId: number) {
    const totalVehicles = await this.vehiclesRepo.count();
    const user = await this.usersRepo.findOne({
      where: { id: userId },
      select: { account_balance: true },
    });
    const userBalance = Number(user?.account_balance ?? 0);
    return { totalVehicles, userBalance };
  }
}
