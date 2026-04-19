import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import {
  GenerationParams,
  BriefGenerationParams,
  BriefTrack,
} from '../../../shared/interfaces/generation.interfaces';
import { ClaudeParseError } from '../../../shared/errors/claude.errors';

const MODEL = 'claude-sonnet-4-6';

const SYSTEM_PROMPT = `You are a playlist generation assistant. Analyze the user's request and return ONLY valid JSON — no markdown, no prose.

Determine the generation mode:
- "vibe": mood/genre/activity prompt with no specific track/artist references as aesthetic anchors
- "brief": creative brief with reference tracks/artists, thematic constraints, or explicit exclusions

Mode 1 (vibe) response schema:
{
  "mode": "vibe",
  "playlist_name": string,
  "seed_genres": string[],       // 1-5 Spotify genre seeds
  "seed_artist_names": string[], // optional, artist names (resolved to IDs later)
  "target_energy": number,       // 0.0–1.0, optional
  "target_valence": number,      // 0.0–1.0, optional
  "target_danceability": number, // 0.0–1.0, optional
  "target_tempo": number,        // BPM 60–200, optional
  "target_acousticness": number, // 0.0–1.0, optional
  "limit": number                // track count requested by user, default 50
}

Mode 2 (brief) response schema:
{
  "mode": "brief",
  "playlist_name": string,
  "needs_web_search": boolean,   // true if current knowledge is insufficient
  "reasoning": string,           // curatorial rationale shown to user
  "tracks": [
    { "artist": string, "track": string, "reason": string }
  ]
}

Total seeds (seed_genres + seed_artist_names) must not exceed 5.`;

const REPLACEMENT_PROMPT = (unresolved: string[], originalPrompt: string) =>
  `The following tracks from your previous playlist recommendation were not found on Spotify:
${unresolved.map((t) => `- ${t}`).join('\n')}

Original brief: "${originalPrompt}"

Suggest replacement tracks that match the same brief. Return ONLY a JSON array:
[{ "artist": string, "track": string, "reason": string }]`;

@Injectable()
export class PromptParserService {
  private readonly client: Anthropic;

  constructor(private readonly config: ConfigService) {
    this.client = new Anthropic({
      apiKey: this.config.getOrThrow<string>('ANTHROPIC_API_KEY'),
    });
  }

  async parsePrompt(userPrompt: string, limit: number = 50): Promise<GenerationParams> {
    const message = await this.client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: `${userPrompt}\n\nRequested track count: ${limit}` }],
    });

    const parsed = this.extractAndParse(message.content);

    if (parsed.mode === 'brief' && (parsed as BriefGenerationParams).needs_web_search) {
      return this.parseWithWebSearch(userPrompt, limit);
    }

    return parsed;
  }

  async requestReplacements(unresolved: string[], originalPrompt: string): Promise<BriefTrack[]> {
    const message = await this.client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      messages: [{ role: 'user', content: REPLACEMENT_PROMPT(unresolved, originalPrompt) }],
    });

    const text = this.extractText(message.content);
    try {
      return JSON.parse(text) as BriefTrack[];
    } catch {
      throw new ClaudeParseError(`replacement response is not valid JSON: ${text}`);
    }
  }

  private async parseWithWebSearch(userPrompt: string, limit: number): Promise<GenerationParams> {
    const message = await this.client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      tools: [{ type: 'web_search_20250305' as const, name: 'web_search' }],
      messages: [{ role: 'user', content: `${userPrompt}\n\nRequested track count: ${limit}` }],
    });

    return this.extractAndParse(message.content);
  }

  private extractText(content: Anthropic.Messages.ContentBlock[]): string {
    // Find the last text block (after any tool_use / tool_result blocks)
    const textBlocks = content.filter((b) => b.type === 'text');
    if (textBlocks.length === 0) {
      throw new ClaudeParseError('no text block in Claude response');
    }
    return (textBlocks[textBlocks.length - 1] as Anthropic.Messages.TextBlock).text;
  }

  private extractAndParse(content: Anthropic.Messages.ContentBlock[]): GenerationParams {
    const text = this.extractText(content);

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ClaudeParseError(`response is not valid JSON: ${text}`);
    }

    if (!parsed || typeof parsed !== 'object' || !('mode' in parsed)) {
      throw new ClaudeParseError('missing "mode" field in Claude JSON response');
    }

    const mode = (parsed as Record<string, unknown>).mode;
    if (mode !== 'vibe' && mode !== 'brief') {
      throw new ClaudeParseError(`unknown mode "${String(mode)}"`);
    }

    return parsed as GenerationParams;
  }
}
