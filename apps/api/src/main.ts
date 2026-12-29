import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: false, rawBody: true });
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.enableCors({ origin: process.env.PUBLIC_WEB_URL?.split(',') ?? true, credentials: true });
  app.enableShutdownHooks();
  // Behind Caddy: trust the proxy so @Ip() and rate limits see the real client address.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  // The API description is for developers only; production does not publish it.
  if (process.env.APP_ENV !== 'production') {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('siftə.az API').setVersion('0.1.0').addBearerAuth().build(),
    );
    SwaggerModule.setup('api/docs', app, doc, { jsonDocumentUrl: 'api/openapi.json' });
  }

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`API on :${port}`, 'Bootstrap');
}
await bootstrap();
