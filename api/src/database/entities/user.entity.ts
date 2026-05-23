import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'User' })
export class UserEntity {
  @PrimaryGeneratedColumn({ name: 'id', type: 'int' })
  id!: number;

  @Column({ name: 'user_email', type: 'varchar', length: 255 })
  user_email!: string;

  @Column({ name: 'user_password', type: 'varchar', length: 255 })
  user_password!: string;

  @Column({ name: 'user_first_name', type: 'varchar', length: 100 })
  user_first_name!: string;

  @Column({ name: 'user_last_name', type: 'varchar', length: 100 })
  user_last_name!: string;

  @Column({ name: 'user_phone', type: 'varchar', length: 20 })
  user_phone!: string;

  @Column({ name: 'role', type: 'varchar', length: 32, default: 'user' })
  role!: string;

  @Column({ name: 'account_balance', type: 'int', default: 0 })
  account_balance!: number;

  @Column({ name: 'created_at', type: 'timestamptz', nullable: true })
  created_at!: Date | null;
}
