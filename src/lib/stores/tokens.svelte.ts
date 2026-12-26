import {
  countTokensSync as rawCountSync,
  countTokens,
  countTokensBatch,
  countTokensHeuristic,
  onTokenCacheUpdate,
  isApproximateTokenCount,
} from '../utils/tokens';
export class TokenStateStore {
  version = $state(0);
  constructor() {
    onTokenCacheUpdate(() => {
      this.version += 1;
    });
  }
  count(text: string | null | undefined): number {
    const _ = this.version;
    return rawCountSync(text);
  }
  heuristic(text: string | null | undefined): number {
    return countTokensHeuristic(text);
  }
  approximate(text: string | null | undefined): boolean {
    const _ = this.version;
    return isApproximateTokenCount(text);
  }
  async exact(text: string | null | undefined): Promise<number> {
    return countTokens(text);
  }
  async exactBatch(texts: string[]): Promise<number[]> {
    return countTokensBatch(texts);
  }
}
export const tokenStore = new TokenStateStore();
