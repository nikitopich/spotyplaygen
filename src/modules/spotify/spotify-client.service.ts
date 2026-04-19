import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance, AxiosResponse, isAxiosError } from 'axios';
import { OAuthService } from './services/oauth.service';
import { SpotifyTokens } from '../../shared/interfaces/spotify.interfaces';
import { SpotifyAuthExpiredError } from '../../shared/errors/spotify.errors';

const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';
const SPOTIFY_ACCOUNTS_BASE = 'https://accounts.spotify.com';
const TOKEN_EXPIRY_BUFFER_MS = 60_000; // refresh 60s before expiry

@Injectable()
export class SpotifyClientService {
  private readonly http: AxiosInstance;

  constructor(
    private readonly config: ConfigService,
    private readonly oauthService: OAuthService,
  ) {
    this.http = axios.create({ baseURL: SPOTIFY_API_BASE });
  }

  async get<T>(
    telegramUserId: number,
    path: string,
    params?: Record<string, string | number | boolean>,
  ): Promise<T> {
    const accessToken = await this.ensureFreshToken(telegramUserId);
    return this.executeWithRetry(() =>
      this.http
        .get<T>(path, {
          params,
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        .then((r) => r.data),
    );
  }

  async post<T>(
    telegramUserId: number,
    path: string,
    data?: unknown,
  ): Promise<T> {
    const accessToken = await this.ensureFreshToken(telegramUserId);
    return this.executeWithRetry(() =>
      this.http
        .post<T>(path, data, {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        .then((r) => r.data),
    );
  }

  private async ensureFreshToken(telegramUserId: number): Promise<string> {
    const tokens = this.oauthService.getTokens(telegramUserId);
    if (!tokens) {
      throw new SpotifyAuthExpiredError(telegramUserId);
    }
    if (Date.now() >= tokens.expiresAt - TOKEN_EXPIRY_BUFFER_MS) {
      return this.refreshTokens(telegramUserId, tokens.refreshToken);
    }
    return tokens.accessToken;
  }

  private async refreshTokens(
    telegramUserId: number,
    refreshToken: string,
  ): Promise<string> {
    const clientId = this.config.getOrThrow<string>('SPOTIFY_CLIENT_ID');
    const clientSecret = this.config.getOrThrow<string>('SPOTIFY_CLIENT_SECRET');
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    let response: AxiosResponse<{
      access_token: string;
      expires_in: number;
      refresh_token?: string;
    }>;

    try {
      response = await axios.post(
        `${SPOTIFY_ACCOUNTS_BASE}/api/token`,
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
        }),
        { headers: { Authorization: `Basic ${basic}` } },
      );
    } catch {
      this.oauthService.removeTokens(telegramUserId);
      throw new SpotifyAuthExpiredError(telegramUserId);
    }

    const { access_token, expires_in, refresh_token } = response.data;
    const updated: SpotifyTokens = {
      accessToken: access_token,
      refreshToken: refresh_token ?? refreshToken,
      expiresAt: Date.now() + expires_in * 1000,
    };
    this.oauthService.storeTokens(telegramUserId, updated);
    return updated.accessToken;
  }

  private async executeWithRetry<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 429) {
        const retryAfter = Number(err.response.headers['retry-after'] ?? 1);
        await new Promise((resolve) =>
          setTimeout(resolve, retryAfter * 1000),
        );
        return fn();
      }
      throw err;
    }
  }
}