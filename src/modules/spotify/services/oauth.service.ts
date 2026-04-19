import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';
import axios from 'axios';
import { SpotifyTokens } from '../../../shared/interfaces/spotify.interfaces';

const SPOTIFY_ACCOUNTS_BASE = 'https://accounts.spotify.com';
const SCOPES = [
  'playlist-modify-public',
  'playlist-modify-private',
  'user-read-private',
].join(' ');

@Injectable()
export class OAuthService {
  private readonly tokenStore = new Map<number, SpotifyTokens>();
  // Temporary store for PKCE code verifiers (cleared after exchange)
  private readonly codeVerifierStore = new Map<number, string>();

  constructor(private readonly config: ConfigService) {}

  buildAuthUrl(telegramUserId: number): string {
    const clientId = this.config.getOrThrow<string>('SPOTIFY_CLIENT_ID');
    const redirectUri = this.config.getOrThrow<string>('SPOTIFY_REDIRECT_URI');

    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    this.codeVerifierStore.set(telegramUserId, codeVerifier);

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: SCOPES,
      redirect_uri: redirectUri,
      state: String(telegramUserId),
      code_challenge_method: 'S256',
      code_challenge: codeChallenge,
    });

    return `${SPOTIFY_ACCOUNTS_BASE}/authorize?${params}`;
  }

  async exchangeCode(code: string, telegramUserId: number): Promise<void> {
    const clientId = this.config.getOrThrow<string>('SPOTIFY_CLIENT_ID');
    const redirectUri = this.config.getOrThrow<string>('SPOTIFY_REDIRECT_URI');

    const codeVerifier = this.codeVerifierStore.get(telegramUserId);
    this.codeVerifierStore.delete(telegramUserId);

    if (!codeVerifier) {
      throw new Error(`No PKCE code verifier found for user ${telegramUserId}`);
    }

    const { data } = await axios.post<{
      access_token: string;
      refresh_token: string;
      expires_in: number;
    }>(
      `${SPOTIFY_ACCOUNTS_BASE}/api/token`,
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        code_verifier: codeVerifier,
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
    );

    this.tokenStore.set(telegramUserId, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    });
  }

  getTokens(telegramUserId: number): SpotifyTokens | undefined {
    return this.tokenStore.get(telegramUserId);
  }

  storeTokens(telegramUserId: number, tokens: SpotifyTokens): void {
    this.tokenStore.set(telegramUserId, tokens);
  }

  removeTokens(telegramUserId: number): void {
    this.tokenStore.delete(telegramUserId);
    this.codeVerifierStore.delete(telegramUserId);
  }

  isConnected(telegramUserId: number): boolean {
    return this.tokenStore.has(telegramUserId);
  }
}