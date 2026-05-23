import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseService } from '../database/database.service';
import { UserEntity } from '../database/entities/user.entity';
import { VehicleEntity } from '../database/entities/vehicle.entity';
import { AppDataService } from './app-data.service';
import { GatewayResolver } from './gateway.resolver';
import { JsonScalar } from './json.scalar';
import { VideoCallGateway } from './video-call.gateway';
import {
  AuthController,
  DashboardController,
  PaymentsController,
  RealtimeGateway,
  TicketsController,
  VehiclesController,
} from './legacy-api.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, VehicleEntity])],
  controllers: [
    AuthController,
    DashboardController,
    VehiclesController,
    TicketsController,
    PaymentsController,
  ],
  providers: [
    DatabaseService,
    AppDataService,
    GatewayResolver,
    JsonScalar,
    RealtimeGateway,
    VideoCallGateway,
  ],
  exports: [DatabaseService, AppDataService, RealtimeGateway],
})
export class GatewayModule {}
