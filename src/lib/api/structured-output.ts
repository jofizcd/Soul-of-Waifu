export const COMPANION_DECISION_SCHEMA_NAME = 'companion_decision';
export const COMPANION_DECISION_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    thought: {
      type: 'string',
      description: 'One short sentence of internal reasoning.',
    },
    action: {
      type: 'string',
      enum: ['speak', 'idle', 'micro_react', 'inner_thought', 'use_tool'],
      description: 'The single next action.',
    },
    grounded_in: { type: 'array', items: { type: 'string' } },
    spoken_response: {
      type: 'string',
      description: 'Required only when action is speak: one or two sentences.',
    },
    inner_thought_text: {
      type: 'string',
      description: 'Required only when action is inner_thought: one short sentence.',
    },
    emotion: {
      type: 'string',
      enum: [
        'neutral', 'curious', 'warm', 'amused', 'concerned',
        'playful', 'relaxed', 'sleepy', 'melancholy', 'excited',
      ],
      description: 'Visible emotion to show on screen.',
    },
    tool_name: {
      type: 'string',
      description: 'Required only when action is use_tool: one of the advertised tools.',
    },
    tool_args: {
      type: 'object',
      description: 'Arguments for the tool; must be an object, may be empty.',
    },
  },
  required: ['thought', 'action'],
  additionalProperties: true,
};
export type BrainResponseFormat =
  | { type: 'json_schema'; json_schema: { name: string; schema: Record<string, unknown> } }
  | { type: 'json_object' };
export function getBrainResponseFormat(method: string): BrainResponseFormat | null {
  if (method === 'Anthropic') return null;
  if (method === 'Z.AI') return { type: 'json_object' };
  return {
    type: 'json_schema',
    json_schema: { name: COMPANION_DECISION_SCHEMA_NAME, schema: COMPANION_DECISION_JSON_SCHEMA },
  };
}
export function buildAnthropicBrainOutputConfig(schema: Record<string, unknown> = COMPANION_DECISION_JSON_SCHEMA): Record<string, unknown> {
  return {
    output_config: {
      format: { type: 'json_schema', schema },
    },
  };
}
export function looksLikeFormatRejection(body: unknown): boolean {
  const text = String(body ?? '');
  return /response_format|output_config|json_schema|response_mime|mime type|additionalproperties/i.test(text);
}
export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && typeof v !== 'function')
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
  }
  const s = JSON.stringify(value);
  return typeof s === 'string' ? s : String(value);
}


export function toolCallSignature(name: string, args: unknown): string {
  return `${String(name || '').trim()}|${stableStringify(args ?? {})}`;
}
