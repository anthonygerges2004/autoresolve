import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  constructor(private readonly dataSource: DataSource) {}

  async query<R = any>(text: string, params: unknown[] = []): Promise<{ rows: R[]; rowCount: number }> {
    const rows = (await this.dataSource.query(text, params)) as R[];
    return { rows, rowCount: rows.length };
  }

  async getClient() {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    return {
      query: async (text: string, params: unknown[] = []) => {
        const rows = (await runner.query(text, params)) as any[];
        return { rows: Array.isArray(rows) ? rows : [], rowCount: Array.isArray(rows) ? rows.length : 0 };
      },
      release: () => runner.release(),
    };
  }

  async onModuleDestroy() {}
}
