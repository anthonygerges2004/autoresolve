import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ConfigService } from '@nestjs/config';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule } from '@nestjs/graphql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import { UserEntity } from './database/entities/user.entity';
import { VehicleEntity } from './database/entities/vehicle.entity';
import { UsersModule } from './users/users.module';
import { GatewayModule } from './gateway/gateway.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: join(process.cwd(), 'src/gateway/graphqltypes/schema.gql'),
      path: '/graphql',
      context: ({ req, res }: { req: unknown; res: unknown }) => ({ req, res }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const host = config.get<string>('DATABASE_HOST') || config.get<string>('DB_HOST') || 'localhost';
        const username = config.get<string>('DATABASE_USER') || config.get<string>('DB_USER') || 'postgres';
        const password = config.get<string>('DATABASE_PASSWORD') || config.get<string>('DB_PASSWORD') || 'postgres';
        const database = config.get<string>('DATABASE_NAME') || config.get<string>('DB_NAME') || 'autoresolve';
        const portRaw = config.get<string>('DATABASE_PORT') || config.get<string>('DB_PORT') || '5432';
        return {
          type: 'postgres' as const,
          host,
          port: Number(portRaw),
          username,
          password,
          database,
          entities: [UserEntity, VehicleEntity],
          synchronize: false,
          logging: false,
          retryAttempts: 2,
          retryDelay: 1000,
          extra: {
            max: 6,
            connectionTimeoutMillis: 15000,
            idleTimeoutMillis: 15000,
            keepAlive: true,
          },
        };
      },
    }),
    UsersModule,
    GatewayModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
