import { Field, Float, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class DashboardSummaryGql {
  @Field(() => Int)
  totalVehicles!: number;

  @Field(() => Float)
  userBalance!: number;
}
