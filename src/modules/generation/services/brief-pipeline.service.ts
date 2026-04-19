import { Injectable } from '@nestjs/common';
import { PromptParserService } from '../../claude/services/prompt-parser.service';
import { SearchService } from '../../spotify/services/search.service';
import {
  BriefGenerationParams,
  BriefTrack,
  ResolvedTrack,
} from '../../../shared/interfaces/generation.interfaces';

const BRIEF_MIN_TRACKS = 15;
const BRIEF_MAX_REPLACEMENT_ROUNDS = 2;

export interface BriefPipelineResult {
  tracks: ResolvedTrack[];
  reasoning: string;
  playlistName: string;
  belowMinimum: boolean;
}

@Injectable()
export class BriefPipelineService {
  constructor(
    private readonly promptParser: PromptParserService,
    private readonly searchService: SearchService,
  ) {}

  async run(telegramUserId: number, userPrompt: string, limit: number): Promise<BriefPipelineResult> {
    const params = (await this.promptParser.parsePrompt(userPrompt, limit)) as BriefGenerationParams;

    let pendingTracks = params.tracks;
    const resolved: ResolvedTrack[] = [];

    for (let round = 0; round <= BRIEF_MAX_REPLACEMENT_ROUNDS; round++) {
      const results = await Promise.allSettled(
        pendingTracks.map((t) => this.searchService.findTrackId(telegramUserId, t.artist, t.track)),
      );

      const unresolved: BriefTrack[] = [];
      results.forEach((r, i) => {
        const id = r.status === 'fulfilled' ? r.value : null;
        if (id) {
          resolved.push({
            spotifyId: id,
            uri: `spotify:track:${id}`,
            name: pendingTracks[i].track,
            artist: pendingTracks[i].artist,
          });
        } else {
          unresolved.push(pendingTracks[i]);
        }
      });

      if (unresolved.length === 0 || round === BRIEF_MAX_REPLACEMENT_ROUNDS) break;

      const replacements = await this.promptParser.requestReplacements(
        unresolved.map((t) => `${t.artist} - ${t.track}`),
        userPrompt,
      );
      pendingTracks = replacements;
    }

    return {
      tracks: resolved,
      reasoning: params.reasoning,
      playlistName: params.playlist_name,
      belowMinimum: resolved.length < BRIEF_MIN_TRACKS,
    };
  }
}
