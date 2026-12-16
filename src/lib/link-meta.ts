export interface LinkMeta {
  title: string | null;
  iconUrl: string | null;
}

const MAX_BYTES = 1_500_000;

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3]) : null;
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');

export function parseLinkMeta(html: string, pageUrl: string): LinkMeta {
  const icons = (html.match(/<link\b[^>]*>/gi) ?? [])
    .map((tag) => ({
      rel: (attr(tag, 'rel') ?? '').toLowerCase(),
      href: attr(tag, 'href'),
      size: parseInt(attr(tag, 'sizes') ?? '0', 10) || 0,
    }))
    .filter((l) => l.href && /(^|\s)(icon|apple-touch-icon)/.test(l.rel))
    // apple-touch-icon costuma ser o maior e mais bonito num botao
    .sort((a, b) => Number(b.rel.includes('apple')) - Number(a.rel.includes('apple')) || b.size - a.size);
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1].trim();
  return {
    title: title ? decode(title) : null,
    iconUrl: icons.length ? new URL(decode(icons[0].href!), pageUrl).toString() : null,
  };
}

export async function getLinkMeta(url: string): Promise<LinkMeta> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'Accept-Language': 'pt-BR' } });
  const fallback = `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(new URL(url).hostname)}`;
  if (!res.ok || !res.body) return { title: null, iconUrl: fallback };
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
    size += chunk.length;
    if (size >= MAX_BYTES) break;
  }
  const meta = parseLinkMeta(Buffer.concat(chunks).toString('utf8'), res.url || url);
  return { title: meta.title, iconUrl: meta.iconUrl ?? fallback };
}
