export class ClaudeParseError extends Error {
  constructor(reason: string) {
    super(`Failed to parse Claude response: ${reason}`);
    this.name = 'ClaudeParseError';
  }
}