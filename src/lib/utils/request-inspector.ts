function fingerprint(value: string) {
  let hash = 2166136261;
  for (let i=0; i<value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function inspectRequest(payload: Record<string, any>) {
  const visible = (content: any): string => typeof content === 'string' ? content :
    Array.isArray(content) ? content.map(p => p.type === 'text' ? p.text : '[' + p.type + ']').join('\n') : '';
  return {
    model: payload.model, max_tokens: payload.max_completion_tokens ?? payload.max_tokens, n_predict: payload.n_predict,
    temperature: payload.temperature, top_p: payload.top_p, stop: payload.stop ?? payload.stop_sequences,
    tools: payload.tools?.map((t:any) => t.function?.name ?? t.name),
    system: visible(payload.system),
    systemHash: fingerprint(visible(payload.system || payload.messages?.find((m:any) => m.role === 'system')?.content)),
    messages: (payload.messages ?? []).map((m:any) => ({
      role: m.role, length: visible(m.content).length, content: m.role === 'tool' ? '[tool result]' : visible(m.content), calls: m.tool_calls?.map((c:any) => c.function?.name)
    })),
    finish: '…'
  };
}
export type RequestView = ReturnType<typeof inspectRequest> & { preset?:string; phase?:string };
