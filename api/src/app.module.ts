import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { validateEnv } from './common/config/env.validation.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { HealthController } from './health/health.controller.js';
import { HealthService } from './health/health.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RateLimitModule } from './rate-limit/rate-limit.module.js';
import { AuditLogModule } from './audit-logs/audit-log.module.js';
import { AccessModule } from './access/access.module.js';
import { ProfilesModule } from './profiles/profiles.module.js';
import { InstitutionMembershipsModule } from './institution-memberships/institution-memberships.module.js';
import { AdminModule } from './admin/admin.module.js';
import { QuestionBankModule } from './question-bank/question-bank.module.js';
import { StudentPortalModule } from './student-portal/student-portal.module.js';
import { DemoTestModule } from './demo-test/demo-test.module.js';
import { TestSeriesModule } from './test-series/test-series.module.js';
import { ExaminationEngineModule } from './examination-engine/examination-engine.module.js';
import { OfflineExaminationModule } from './offline-examination/offline-examination.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

const isTestEnv =
  process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: isTestEnv ? ['.env.test.local', '.env.test'] : '.env',
      validate: validateEnv,
    }),
    PrismaModule,
    RateLimitModule,
    AuditLogModule,
    AccessModule,
    ProfilesModule,
    InstitutionMembershipsModule,
    AdminModule,
    QuestionBankModule,
    StudentPortalModule,
    DemoTestModule,
    TestSeriesModule,
    ExaminationEngineModule,
    OfflineExaminationModule,
    ...(process.env.OBSERVE_APP_KEY &&
    process.env.OBSERVE_APP_SECRET &&
    process.env.OBSERVE_APP_KEY !== 'YOUR_APP_KEY'
      ? [
          ObserveModule.forRoot({
            appKey: process.env.OBSERVE_APP_KEY,
            appSecret: process.env.OBSERVE_APP_SECRET,
            serviceId: 'api',
          }),
        ]
      : []),
  ],
  controllers: [AppController, HealthController],
  providers: [AppService, HealthService],
})
export class AppModule {}
