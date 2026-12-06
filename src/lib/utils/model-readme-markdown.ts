import { sanitizeUntrustedHtml } from './sanitize-html';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveHfUrl(rawUrl: string, repoId?: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^(https?:|\/\/|data:|blob:)/i.test(trimmed)) {
    return trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  }
  if (!repoId) return trimmed;
  const cleanPath = trimmed.replace(/^\.?\//, '');
  return `https://huggingface.co/${repoId}/resolve/main/${cleanPath}`;
}


function formatInlineMarkdown(str: string, repoId?: string): string {
  if (!str) return '';

  let res = str;

  res = res.replace(/\*\*(.+?)\*\*/g, '<strong class="font-bold text-white">$1</strong>');
  res = res.replace(/__(.+?)__/g, '<strong class="font-bold text-white">$1</strong>');

  res = res.replace(/~~(.+?)~~/g, '<s class="line-through text-white/50">$1</s>');

  res = res.replace(/\*([^*\n]+)\*/g, '<em class="italic text-white/90">$1</em>');
  res = res.replace(/(^|[\s(])_([^_\n]+)_/g, '$1<em class="italic text-white/90">$2</em>');

  res = res.replace(/\[!\[([^\]]*)\]\(([^)]+)\)\]\(([^)]+)\)/g, (_m, alt: string, imgUrl: string, linkUrl: string) => {
    const resolvedImg = resolveHfUrl(imgUrl, repoId);
    return `<a href="${escapeHtml(linkUrl)}" target="_blank" rel="noreferrer noopener" class="inline-block align-middle my-0.5 mr-1.5 hover:opacity-80 transition-opacity"><img src="${escapeHtml(resolvedImg)}" alt="${escapeHtml(alt)}" class="inline-block h-5 rounded" onerror="this.style.display='none'" /></a>`;
  });

  res = res.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
    const safeUrl = resolveHfUrl(url, repoId);
    return `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noreferrer noopener" class="text-sky-400 hover:text-sky-300 underline underline-offset-2 transition-colors font-medium">${label}</a>`;
  });

  return res;
}

export function renderModelReadmeMarkdown(raw: string, repoId?: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let text = raw.replace(/^---[\s\S]*?---\s*/m, '');

  text = text.replace(/\r\n/g, '\n');

  const codeBlocks: string[] = [];
  const inlineCodes: string[] = [];
  const tables: string[] = [];
  const detailsBlocks: string[] = [];

  text = text.replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_m, lang: string, code: string) => {
    const langDisplay = (lang || '').trim().toUpperCase() || 'CODE';
    const escapedCode = escapeHtml(code.trim());
    const idx = codeBlocks.length;
    codeBlocks.push(
      `<div class="my-3.5 rounded-xl overflow-hidden border border-white/10 bg-[#0b0c12]">` +
        `<div class="px-3.5 py-1.5 bg-white/[0.04] text-[10px] font-mono font-bold text-amber-400 border-b border-white/10 flex items-center justify-between">` +
          `<span>⚡ ${langDisplay}</span>` +
        `</div>` +
        `<pre class="p-3.5 text-xs font-mono text-emerald-300/90 overflow-x-auto whitespace-pre leading-relaxed font-sans-code">${escapedCode}</pre>` +
      `</div>`
    );
    return `@@@SOW_CODE_${idx}@@@`;
  });

  text = text.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    const idx = inlineCodes.length;
    inlineCodes.push(
      `<code class="px-1.5 py-0.5 rounded-md bg-white/10 text-amber-300 font-mono text-[0.88em] border border-white/10">${escapeHtml(code)}</code>`
    );
    return `@@@SOW_INLINE_${idx}@@@`;
  });

  text = text.replace(/<details[^>]*>([\s\S]*?)<\/details>/gi, (_m, inner: string) => {
    let summaryText = 'Подробнее / Details';
    let bodyText = inner;
    const summaryMatch = inner.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i);
    if (summaryMatch) {
      summaryText = summaryMatch[1].trim();
      bodyText = inner.replace(/<summary[^>]*>[\s\S]*?<\/summary>/i, '');
    }
    const idx = detailsBlocks.length;
    const renderedBody = renderModelReadmeMarkdown(bodyText.trim(), repoId);
    detailsBlocks.push(
      `<details class="my-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-white/80 transition-all open:bg-white/[0.04]">` +
        `<summary class="cursor-pointer font-bold text-amber-400 select-none hover:text-amber-300 py-1 focus:outline-none flex items-center gap-2">` +
          `<span>▶</span> <span>${summaryText}</span>` +
        `</summary>` +
        `<div class="mt-2.5 pt-2.5 border-t border-white/10 space-y-2 text-white/85">${renderedBody}</div>` +
      `</details>`
    );
    return `@@@SOW_DETAILS_${idx}@@@`;
  });

  const tableRegex = /(?:(?:^|\n)\|[^\n]+\|\n\|[\s\-:|]+\|\n(?:\|[^\n]+\|(?:\n|$))+)/g;
  text = text.replace(tableRegex, (rawTable) => {
    const lines = rawTable.trim().split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return rawTable;

    const parseRow = (line: string) =>
      line
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((cell) => cell.trim());

    const headerCells = parseRow(lines[0]);
    const alignRules = parseRow(lines[1]).map((del) => {
      const left = del.startsWith(':');
      const right = del.endsWith(':');
      if (left && right) return 'text-center';
      if (right) return 'text-right';
      return 'text-left';
    });

    const bodyRows = lines.slice(2);

    const thead = `<thead class="bg-white/[0.06] text-white font-bold border-b border-white/10"><tr>` +
      headerCells.map((c, i) => `<th class="px-3.5 py-2.5 text-xs font-semibold ${alignRules[i] || 'text-left'}">${formatInlineMarkdown(c, repoId)}</th>`).join('') +
      `</tr></thead>`;

    const tbody = `<tbody class="divide-y divide-white/5">` +
      bodyRows.map((r) => {
        const cells = parseRow(r);
        return `<tr class="hover:bg-white/[0.03] transition-colors">` +
          cells.map((c, i) => `<td class="px-3.5 py-2 text-xs text-white/80 ${alignRules[i] || 'text-left'}">${formatInlineMarkdown(c, repoId)}</td>`).join('') +
          `</tr>`;
      }).join('') +
      `</tbody>`;

    const idx = tables.length;
    tables.push(
      `<div class="my-4 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.02]">` +
        `<table class="w-full border-collapse text-left text-xs">${thead}${tbody}</table>` +
      `</div>`
    );
    return `\n@@@SOW_TABLE_${idx}@@@\n`;
  });

  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt: string, url: string) => {
    const resolved = resolveHfUrl(url, repoId);
    if (!resolved) return '';
    return `<div class="my-4 flex justify-center"><img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" loading="lazy" class="max-w-full max-h-[500px] rounded-xl border border-white/10 shadow-xl object-contain" onerror="this.style.opacity='0.4'; this.title='Image could not be loaded';" /></div>`;
  });

  text = text.replace(/<img\s+([^>]*?)>/gi, (_m, attrs: string) => {
    const srcMatch = attrs.match(/src=["']([^"']+)["']/i);
    if (!srcMatch) return '';
    const src = srcMatch[1];
    const resolved = resolveHfUrl(src, repoId);
    const altMatch = attrs.match(/alt=["']([^"']+)["']/i);
    const alt = altMatch ? altMatch[1] : 'Model Image';
    const widthMatch = attrs.match(/width=["']?(\d+%?|\d+px)["']?/i);
    const widthStyle = widthMatch ? `max-width:${widthMatch[1]};` : 'max-width:100%;';

    return `<div class="my-4 flex justify-center"><img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" loading="lazy" style="${widthStyle}" class="max-h-[500px] rounded-xl border border-white/10 shadow-xl object-contain" onerror="this.style.opacity='0.4';" /></div>`;
  });

  text = text.replace(/^######\s+(.*)$/gm, '<h6 class="text-xs font-bold text-white/70 uppercase tracking-wider mt-3 mb-1.5">$1</h6>');
  text = text.replace(/^#####\s+(.*)$/gm, '<h5 class="text-xs font-bold text-amber-300/90 uppercase tracking-wider mt-3.5 mb-1.5">$1</h5>');
  text = text.replace(/^####\s+(.*)$/gm, '<h4 class="text-sm font-bold text-white/90 mt-4 mb-2">$1</h4>');
  text = text.replace(/^###\s+(.*)$/gm, '<h3 class="text-base font-bold text-amber-300 mt-5 mb-2.5 flex items-center gap-2"><span>$1</span></h3>');
  text = text.replace(/^##\s+(.*)$/gm, '<h2 class="text-lg font-bold text-white mt-6 mb-3 pb-1.5 border-b border-white/10 flex items-center gap-2"><span>$1</span></h2>');
  text = text.replace(/^#\s+(.*)$/gm, '<h1 class="text-xl font-black text-white mt-6 mb-3.5 pb-2 border-b border-white/15 flex items-center gap-2"><span class="text-amber-400">✦</span> <span>$1</span></h1>');

  text = text.replace(/^\s*(?:[-*_]\s*){3,}$/gm, '<hr class="border-t border-white/10 my-5" />');

  text = text.replace(/(?:^>\s?(.*)$\n?)+/gm, (block) => {
    const items = block
      .split('\n')
      .map((l) => l.replace(/^>\s?/, ''))
      .filter((l) => l.length > 0)
      .join('<br>');
    return `<blockquote class="border-l-4 border-amber-400/80 bg-amber-400/5 px-4 py-3 my-3.5 rounded-r-xl text-white/85 italic leading-relaxed">${formatInlineMarkdown(items, repoId)}</blockquote>`;
  });

  text = text.replace(/(?:^[\*\-]\s+.*(?:\n|$))+/gm, (block) => {
    const items = [...block.matchAll(/^[\*\-]\s+(.*)$/gm)]
      .map((m) => `<li class="leading-relaxed">${formatInlineMarkdown(m[1], repoId)}</li>`)
      .join('');
    return `<ul class="list-disc list-inside space-y-1.5 my-3 text-white/85 pl-1.5">${items}</ul>`;
  });

  text = text.replace(/(?:^\d+\.\s+.*(?:\n|$))+/gm, (block) => {
    const items = [...block.matchAll(/^\d+\.\s+(.*)$/gm)]
      .map((m) => `<li class="leading-relaxed">${formatInlineMarkdown(m[1], repoId)}</li>`)
      .join('');
    return `<ol class="list-decimal list-inside space-y-1.5 my-3 text-white/85 pl-1.5">${items}</ol>`;
  });

  const paragraphs = text.split(/\n\n+/);
  text = paragraphs
    .map((p) => {
      const trimmed = p.trim();
      if (!trimmed) return '';
      if (
        /^<(?:h[1-6]|ul|ol|blockquote|div|hr|details|table)/i.test(trimmed) ||
        /^@@@SOW_/.test(trimmed)
      ) {
        return trimmed;
      }
      const withBreaks = trimmed.replace(/\n/g, '<br>');
      return `<p class="my-2.5 text-xs text-white/85 leading-relaxed">${formatInlineMarkdown(withBreaks, repoId)}</p>`;
    })
    .join('\n');

  tables.forEach((tbl, idx) => {
    text = text.replace(new RegExp(`@@@SOW_TABLE_${idx}@@@`, 'g'), tbl);
  });
  detailsBlocks.forEach((dt, idx) => {
    text = text.replace(new RegExp(`@@@SOW_DETAILS_${idx}@@@`, 'g'), dt);
  });
  codeBlocks.forEach((code, idx) => {
    text = text.replace(new RegExp(`@@@SOW_CODE_${idx}@@@`, 'g'), code);
  });
  inlineCodes.forEach((code, idx) => {
    text = text.replace(new RegExp(`@@@SOW_INLINE_${idx}@@@`, 'g'), code);
  });

  return sanitizeUntrustedHtml(text);
}
