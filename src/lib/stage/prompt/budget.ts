import { estimateTokenCount } from '../../utils/chat-parsers';
export function countTokensHeuristic(text: string | null | undefined): number {
  return estimateTokenCount(text);
}
export { estimateTokenCount };
