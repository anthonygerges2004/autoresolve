import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'Vehicle' })
export class VehicleEntity {
  @PrimaryGeneratedColumn({ name: 'vehicle_id', type: 'int' })
  vehicle_id!: number;

  @Column({ name: 'plate_number', type: 'varchar', length: 20 })
  plate_number!: string;

  @Column({ name: 'vehicle_make', type: 'varchar', length: 100 })
  vehicle_make!: string;

  @Column({ name: 'vehicle_year', type: 'int' })
  vehicle_year!: number;

  @Column({ name: 'vehicle_color', type: 'varchar', length: 50 })
  vehicle_color!: string;

  @Column({ name: 'vehicle_registration_status', type: 'varchar', length: 50 })
  vehicle_registration_status!: string;

  @Column({ name: 'is_locked', type: 'boolean', default: false })
  is_locked!: boolean;

  @Column({ name: 'vehicle_owner_id', type: 'int' })
  vehicle_owner_id!: number;

  @Column({ name: 'vehicle_owner_name', type: 'varchar', length: 100 })
  vehicle_owner_name!: string;

  @Column({ name: 'vehicle_owner_number', type: 'varchar', length: 20 })
  vehicle_owner_number!: string;
}
