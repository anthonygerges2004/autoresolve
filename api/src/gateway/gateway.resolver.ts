import { Context, Query, Resolver } from '@nestjs/graphql';
import { AppDataService } from './app-data.service';
import { DashboardSummaryGql } from './graphql.types';
import { requireAuthUser } from './legacy-api.service';

@Resolver()
export class GatewayResolver {
  constructor(private readonly data: AppDataService) {}

  @Query(() => DashboardSummaryGql, { name: 'dashboardSummary' })
  dashboardSummary(@Context() ctx: { req?: unknown }) {
    const actor = requireAuthUser(ctx.req);
    return this.data.getDashboardSummary(actor.id);
  }
}
