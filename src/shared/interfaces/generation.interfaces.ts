export interface VibeGenerationParams {
  mode: 'vibe';
  playlist_name: string;
  seed_genres: string[];
  seed_artist_names?: string[];
  target_energy?: number;
  target_valence?: number;
  target_danceability?: number;
  target_tempo?: number;
  target_acousticness?: number;
  limit: number;
}

export interface BriefTrack {
  artist: string;
  track: string;
  reason: string;
}

export interface BriefGenerationParams {
  mode: 'brief';
  playlist_name: string;
  needs_web_search: boolean;
  reasoning: string;
  tracks: BriefTrack[];
}

export type GenerationParams = VibeGenerationParams | BriefGenerationParams;

export interface ResolvedTrack {
  spotifyId: string;
  uri: string; // spotify:track:{id}
  name: string;
  artist: string;
}

export interface PendingPlaylist {
  name: string;
  tracks: ResolvedTrack[];
  reasoning?: string; // Mode 2 only
  expiresAt: number; // Unix ms timestamp
}