import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  // Giao diện Client thân thiện: http://localhost:3004/
  app.useStaticAssets(join(process.cwd(), 'public'));

  // Tài liệu kiểm thử Swagger UI: http://localhost:3004/api-docs
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Bài thực hành số 6 - Sales Workflow Service')
    .setDescription(
      'Dịch vụ kết nối quy trình bán hàng SOA giữa Auth (3000), Product (3001), Order (3002) và Report (3003).',
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Nhập JWT access_token lấy từ POST /api/auth/login',
      },
      'JWT-auth',
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api-docs', app, document);

  const port = process.env.PORT ?? 3004;
  await app.listen(port);
  console.log(`Workflow Service đang chạy tại http://localhost:${port}`);
  console.log(`Swagger UI: http://localhost:${port}/api-docs`);
}
void bootstrap();
