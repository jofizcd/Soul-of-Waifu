
export function buildWebLink(host: string, port: number, token?: string): string {
  const h = (host || '').trim() || '127.0.0.1';
  const t = (token || '').trim();
  return t ? `http://${h}:${port}/?token=${t}` : `http://${h}:${port}/`;
}
