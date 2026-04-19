import { Injectable } from '@nestjs/common';
import { PendingPlaylist } from '../../../shared/interfaces/generation.interfaces';

const TTL_MS = 5 * 60 * 1000;

@Injectable()
export class PendingPlaylistService {
  private readonly store = new Map<number, PendingPlaylist>();
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  set(userId: number, playlist: PendingPlaylist): void {
    this.clearTimer(userId);
    this.store.set(userId, playlist);
    this.timers.set(
      userId,
      setTimeout(() => this.delete(userId), TTL_MS),
    );
  }

  get(userId: number): PendingPlaylist | undefined {
    return this.store.get(userId);
  }

  delete(userId: number): void {
    this.clearTimer(userId);
    this.store.delete(userId);
  }

  private clearTimer(userId: number): void {
    const timer = this.timers.get(userId);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(userId);
    }
  }
}
