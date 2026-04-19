import { Module } from '@nestjs/common';
import { PromptParserService } from './services/prompt-parser.service';

@Module({
  providers: [PromptParserService],
  exports: [PromptParserService],
})
export class ClaudeModule {}