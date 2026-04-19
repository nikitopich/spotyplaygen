import { Injectable } from '@nestjs/common';
import { PromptParserService } from '../../claude/services/prompt-parser.service';
import { SearchService } from '../../spotify/services/search.service';
import { RecommendationsService } from '../../spotify/services/recommendations.service';
import { VibeGenerationParams, ResolvedTrack } from '../../../shared/interfaces/generation.interfaces';
import { NoTracksFoundError } from '../../../shared/errors/generation.errors';

@Injectable()
export class VibePipelineService {
  constructor(
    private readonly promptParser: PromptParserService,
    private readonly searchService: SearchService,
    private readonly recommendationsService: RecommendationsService,
  ) {}

  async run(telegramUserId: number, userPrompt: string, limit: number): Promise<ResolvedTrack[]> {
    const params = await this.promptParser.parsePrompt(userPrompt, limit);
    const vibeParams = params as VibeGenerationParams;

    const artistNames = vibeParams.seed_artist_names ?? [];
    const results = await Promise.allSettled(
      artistNames.map((name) => this.searchService.findArtistId(telegramUserId, name)),
    );
    const seedArtistIds = results
      .filter((r): r is PromiseFulfilledResult<string | null> => r.status === 'fulfilled')
      .map((r) => r.value)
      .filter((id): id is string => id !== null);

    const tracks = await this.recommendationsService.getRecommendations(
      telegramUserId,
      vibeParams,
      seedArtistIds,
    );

    if (tracks.length === 0) {
      throw new NoTracksFoundError();
    }

    return tracks;
  }
}
