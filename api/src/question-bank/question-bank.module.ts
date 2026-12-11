import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DemoTestModule } from '../demo-test/demo-test.module.js';
import { QuestionBankController } from './question-bank.controller.js';
import { QuestionBankService } from './question-bank.service.js';
import { QuestionDuplicateDetectionService } from './question-duplicate-detection.service.js';
import { QuestionMediaAccessService } from './question-media-access.service.js';
import { QuestionMediaController } from './question-media.controller.js';
import { QuestionImportService } from './services/question-import.service.js';

@Module({
  imports: [AuthModule, DemoTestModule],
  controllers: [QuestionBankController, QuestionMediaController],
  providers: [
    QuestionBankService,
    QuestionDuplicateDetectionService,
    QuestionImportService,
    QuestionMediaAccessService,
  ],
  exports: [
    QuestionBankService,
    QuestionDuplicateDetectionService,
    QuestionImportService,
    QuestionMediaAccessService,
  ],
})
export class QuestionBankModule {}
