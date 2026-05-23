import { IsEmail, IsIn, IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class CreateUserDto {
  @IsEmail()
  user_email!: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  user_password?: string;

  @IsString()
  @MinLength(1)
  user_first_name!: string;

  @IsString()
  @MinLength(1)
  user_last_name!: string;

  @IsString()
  @Matches(/^\d{8,15}$/)
  user_phone!: string;

  @IsOptional()
  @IsString()
  @IsIn(['user', 'sub_admin', 'admin'])
  role?: 'user' | 'sub_admin' | 'admin';
}
