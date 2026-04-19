import { Module } from '@nestjs/common';
import { VibePipelineService } from './services/vibe-pipeline.service';
import { BriefPipelineService } from './services/brief-pipeline.service';
import { SpotifyModule } from '../spotify/spotify.module';
import { ClaudeModule } from '../claude/claude.module';

@Module({
  imports: [SpotifyModule, ClaudeModule],
  providers: [VibePipelineService, BriefPipelineService],
  exports: [VibePipelineService, BriefPipelineService],
})
export class GenerationModule {}
