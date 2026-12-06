const PH = '@@@SOW';
const QUOTE_SPAN = (text: string) =>
  `<span class="sow-md-quote font-medium" style="color:var(--quote-color,#E8A040);">${text}</span>`;
const ITALIC_SPAN = (text: string) =>
  `<span class="sow-md-italic" style="color:var(--italic-color,#A0A0A0);">${text}</span>`;
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeUrl(url: string): string | null {
  const u = url.trim();
  if (/^https?:\/\/[^\s"'<>]+$/i.test(u)) return u;
  return null;
}


export function renderChatMarkdown(raw: string, labels?: { copy?: string; copied?: string }): string {
  if (!raw) return '';

  const codeBlocks: string[] = [];
  const inlineCodes: string[] = [];
  const thinkBlocks: string[] = [];

  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  text = text.replace(/\n{3,}/g, '\n\n');

  text = text.replace(/\s*!\[[^\]]*\]\([^)]*\)\s*/g, ' ');

  text = escapeHtml(text);

  let fenceCount = (text.match(/```/g) || []).length;
  let working = fenceCount % 2 === 1 ? `${text}\n\`\`\`` : text;
  working = working.replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_m, lang: string, code: string) => {
    const langDisplay = (lang || '').trim().toUpperCase() || 'CODE';
    const idx = codeBlocks.length;
    const copyLabel = escapeHtml(labels?.copy || 'Copy');
    const copiedLabel = escapeHtml(labels?.copied || 'Copied!');
    codeBlocks.push(
      `<div data-sow-code style="background-color:#0D0E15;border:1px solid rgba(255,255,255,0.1);border-radius:8px;margin:10px 0;overflow:hidden;">` +
        `<div style="background-color:#161822;color:var(--accent-bright,#A78BFA);font-size:10px;font-weight:bold;padding:6px 12px;font-family:Consolas,'Fira Code',monospace;border-bottom:1px solid rgba(255,255,255,0.1);letter-spacing:0.5px;display:flex;align-items:center;justify-content:space-between;gap:8px;"><span>⚡ ${langDisplay}</span>` +
        `<button type="button" data-sow-copy data-copy-tip="${copyLabel}" data-copied-label="${copiedLabel}" style="display:inline-flex;align-items:center;gap:4px;background:transparent;border:1px solid rgba(255,255,255,0.15);border-radius:6px;color:inherit;font:inherit;font-weight:bold;letter-spacing:0.5px;padding:2px 8px;cursor:pointer;opacity:0.75;">⧉<span>${copyLabel}</span></button></div>` +
        `<pre style="margin:0;padding:12px;color:#E2E8F0;font-size:12px;font-family:Consolas,'Fira Code',monospace;background-color:#0D0E15;line-height:1.45;white-space:pre-wrap;">${code.replace(/^\n+|\n+$/g, '')}</pre>` +
        `</div>`,
    );
    return `${PH}CODE${idx}${PH}`;
  });
  text = working;

  text = text.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    const idx = inlineCodes.length;
    inlineCodes.push(
      `<code style="background-color:color-mix(in srgb, var(--accent) 15%, transparent);color:var(--accent-bright,#C084FC);padding:2px 7px;border-radius:5px;border:1px solid color-mix(in srgb, var(--accent) 30%, transparent);font-family:Consolas,'Fira Code',monospace;font-size:0.9em;font-weight:500;">${code}</code>`,
    );
    return `${PH}INLINE${idx}${PH}`;
  });

  const tagNames = '(?:think(?:ing)?|thoughts?|reason(?:ing)?|reflect(?:ion)?|scratch[_\\-\\s]?pad|analysis|inner[_\\-\\s]?monologue|monologue|chain[_\\-\\s]?of[_\\-\\s]?thought|cot|longcat_think)';
  const thinkReplacer = (_m: string, a: string, b?: string): string => {
    const body = (b ?? a ?? '').trim();
    if (!body) return '';
    const idx = thinkBlocks.length;
    thinkBlocks.push(
      `<div style="background-color:rgba(18,18,26,0.85);border:1px solid rgba(139,92,246,0.25);border-left:4px solid #8B5CF6;border-radius:8px;margin:10px 0;">` +
        `<div style="padding:6px 12px;background-color:rgba(139,92,246,0.12);color:#C084FC;font-size:11px;font-weight:bold;letter-spacing:0.8px;">💭 THINKING PROCESS</div>` +
        `<div style="padding:10px 12px;color:#A1A1AA;font-size:12px;font-style:italic;line-height:1.5;">${body.replace(/\n/g, '<br>')}</div>` +
        `</div>`,
    );
    return `${PH}THINK${idx}${PH}`;
  };
  text = text.replace(
    new RegExp(`&lt;\\s*(${tagNames})\\b[^&]*?&gt;([\\s\\S]*?)&lt;\\s*/\\s*\\1\\s*&gt;`, 'gi'),
    thinkReplacer,
  );
  text = text.replace(
    new RegExp(`&lt;\\s*(${tagNames})\\b[^&]*?&gt;([\\s\\S]*)$`, 'gi'),
    thinkReplacer,
  );
  text = text.replace(
    /&lt;\|\s*START_THINKING\s*\|&gt;([\s\S]*?)(?:&lt;\|\s*END_THINKING\s*\|&gt;|$)/gi,
    thinkReplacer,
  );
  text = text.replace(/\[THINK\]([\s\S]*?)(?:\[\/THINK\]|$)/gi, thinkReplacer);
  text = text.replace(/\|begin_of_thought\|([\s\S]*?)(?:\|end_of_thought\||$)/gi, thinkReplacer);
  text = text.replace(/&lt;\|(?:think|thinking|thought|reasoning)\|&gt;([\s\S]*?)(?:&lt;\/\|(?:think|thinking|thought|reasoning)\|&gt;|$)/gi, thinkReplacer);
  text = text.replace(/◁\s*think\s*▷([\s\S]*?)(?:◁\s*\/\s*think\s*▷|$)/gi, thinkReplacer);
  text = text.replace(
    /&lt;\|channel\|&gt;\s*analysis\b[^&]*?&lt;\|message\|&gt;([\s\S]*?)(?:&lt;\|(?:end|return|call)\|&gt;|$)/gi,
    thinkReplacer,
  );
  text = text.replace(
    /&lt;\|channel\|&gt;\s*commentary\b[^&]*?&lt;\|message\|&gt;([\s\S]*?)(?:&lt;\|(?:end|return|call)\|&gt;|$)/gi,
    '',
  );
  text = text.replace(
    /&lt;\|channel\|&gt;\s*final\b[^&]*?&lt;\|message\|&gt;([\s\S]*?)(?:&lt;\|(?:end|return|call)\|&gt;|$)/gi,
    (_m, body: string) => body,
  );
  text = text.replace(/&lt;\|start\|&gt;[\s\S]*?&lt;\|message\|&gt;/gi, '');
  text = text.replace(/&lt;\|(?:end|message|return|call|constrain|channel)\|&gt;/gi, '');
  text = text.replace(/&lt;\|\s*END_THINKING\s*\|&gt;|&lt;\|\s*START_(?:RESPONSE|TEXT)\s*\|&gt;|&lt;\|\s*END_(?:RESPONSE|TEXT)\s*\|&gt;|\[\/THINK\]|\|end_of_thought\|/gi, '');
  text = text.replace(
    new RegExp(`&lt;\\s*/\\s*${tagNames}\\s*&gt;`, 'gi'),
    '',
  );

  text = text.replace(
    /(&quot;.*?&quot;|“.*?”|„.*?”|«.*?»|‘.*?’|‚.*?‘)/g,
    (match) => QUOTE_SPAN(match),
  );
  text = text.replace(/^([—–])([ \t]+)(.+)$/gm, (_match, dash: string, space: string, body: string) =>
    `${dash}${space}${QUOTE_SPAN(body)}`,
  );

  text = text.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  text = text.replace(/__(.+?)__/g, '<b>$1</b>');
  text = text.replace(/~~(.+?)~~/g, '<s style="opacity:0.75;">$1</s>');
  text = text.replace(/\*([^*\n]+)\*/g, (_match, body: string) => `<i>${ITALIC_SPAN(body)}</i>`);
  text = text.replace(/(^|[\s(])_([^_\n]+)_/g, (_match, prefix: string, body: string) =>
    `${prefix}<i>${ITALIC_SPAN(body)}</i>`,
  );

  text = text.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
    const safe = sanitizeUrl(url);
    if (!safe) return label;
    return `<a href="${safe}" target="_blank" rel="noreferrer noopener" style="color:#8AB4F8;text-decoration:underline;">${label}</a>`;
  });

  text = text.replace(/^###\s+(.*)$/gm, '<h3 style="color:#D1D5DB;font-size:1.05em;margin:8px 0 4px 0;font-weight:600;">$1</h3>');
  text = text.replace(/^##\s+(.*)$/gm, '<h2 style="color:#E5E7EB;font-size:1.18em;margin:10px 0 5px 0;font-weight:600;">$1</h2>');
  text = text.replace(/^#\s+(.*)$/gm, '<h1 style="color:#F3F4F6;font-size:1.35em;margin:12px 0 6px 0;font-weight:700;">$1</h1>');

  text = text.replace(/^\s*---+\s*$/gm, '<hr style="border:none;border-top:1px solid rgba(255,255,255,0.12);margin:10px 0;">');

  text = text.replace(/(?:^&gt;\s?(.*)$\n?)+/gm, (block) => {
    const items = block
      .split('\n')
      .map((l) => l.replace(/^&gt;\s?/, ''))
      .filter((l) => l.length > 0)
      .join('<br>');
    return `<div style="border-left:3px solid rgba(139,92,246,0.5);padding:4px 12px;margin:8px 0;color:rgba(255,255,255,0.75);background:rgba(139,92,246,0.06);border-radius:0 8px 8px 0;">${items}</div>`;
  });

  text = text.replace(/(?:^\d+\.\s+.*(?:\n|$))+/gm, (block) => {
    const items = [...block.matchAll(/^\d+\.\s+(.*)$/gm)]
      .map((m) => `<li style="margin-bottom:3px;">${m[1]}</li>`)
      .join('');
    return `<ol style="margin:6px 0 8px 0;padding-left:22px;color:#D1D5DB;">${items}</ol>`;
  });

  text = text.replace(/(?:^[\*\-]\s+.*(?:\n|$))+/gm, (block) => {
    const items = [...block.matchAll(/^[\*\-]\s+(.*)$/gm)]
      .map((m) => `<li style="margin-bottom:3px;">${m[1]}</li>`)
      .join('');
    return `<ul style="margin:6px 0 8px 0;padding-left:22px;color:#D1D5DB;list-style:disc;">${items}</ul>`;
  });

  text = text.replace(/\n/g, '<br>');

  text = text.replace(/<br\s*\/?>\s*(<(?:h[1-3]|hr|ol|ul|div))/gi, '$1');
  text = text.replace(/(<\/(?:h[1-3]|ol|ul|div)>|<hr[^>]*>)\s*<br\s*\/?>/gi, '$1');

  inlineCodes.forEach((html, i) => {
    text = text.replace(`${PH}INLINE${i}${PH}`, html);
  });
  codeBlocks.forEach((html, i) => {
    text = text.replace(`${PH}CODE${i}${PH}`, html);
  });
  thinkBlocks.forEach((html, i) => {
    text = text.replace(`${PH}THINK${i}${PH}`, html);
  });

  text = text.replace(/<br\s*\/?>\s*(<div data-sow-code|<div style="background-color:rgba\(18,18,26)/gi, '$1');
  text = text.replace(/(<div data-sow-code[\s\S]*?<\/div>|<div style="background-color:rgba\(18,18,26[\s\S]*?<\/div>)\s*<br\s*\/?>/gi, '$1');

  return text;
}
