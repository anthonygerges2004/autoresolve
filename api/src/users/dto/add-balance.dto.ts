import { IsNumber, Min } from 'class-validator';

export class AddBalanceDto {
  @IsNumber()
  @Min(0.0001)
  amount!: number;
}
