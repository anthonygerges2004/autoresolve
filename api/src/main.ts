import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  if (!process.env.JWT_SECRET || String(process.env.JWT_SECRET).trim() === '') {
    console.error('[boot] FATAL: set JWT_SECRET in api/.env');
    process.exit(1);
  }

  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.useWebSocketAdapter(new IoAdapter(app));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const port = Number(process.env.PORT || process.env.SERVER_PORT || 3000);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Auto Resolve API')
    .setDescription('REST endpoints under /api/*. GraphQL remains at POST /graphql.')
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT', in: 'header' }, 'JWT')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(port);
  console.log(`NestAPI running on http://localhost:${port}`);
  console.log(`OpenAPI / Swagger UI: http://localhost:${port}/api/docs`);
}

bootstrap();
