export interface SpotifyTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // Unix ms timestamp
}

export interface SpotifyTrack {
  id: string;
  uri: string; // spotify:track:{id}
  name: string;
  artists: { name: string }[];
}

export interface SpotifyUser {
  id: string;
  displayName: string;
}

export interface SpotifyPlaylist {
  id: string;
  url: string; // https://open.spotify.com/playlist/{id}
}