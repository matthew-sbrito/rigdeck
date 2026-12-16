// posicionamento livre na grade. y e absoluto: com paginas, pagina = floor(y / rows)
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function sizeOf(preset, cols, rows, saved) {
  let [w, h] = preset?.size === '2x1' ? [2, 1] : preset?.size === '2x2' ? [2, 2] : [1, 1];
  // o tamanho escolhido arrastando a borda vence o padrao
  if (saved?.w && saved?.h) [w, h] = [saved.w, saved.h];
  return { w: Math.min(w, cols), h: Math.min(h, rows) };
}

// nao deixa o item atravessar a borda da grade nem a quebra de pagina
function clamp({ x, y, w, h }, cols, rows) {
  const out = { x: Math.max(0, Math.min(x, cols - w)), y: Math.max(0, y), w, h };
  if (rows !== Infinity && (out.y % rows) + h > rows) out.y += rows - h - (out.y % rows);
  return out;
}

// items: [{ id, w, h, pos?: {x, y} }] -> Map id -> {x, y, w, h}
export function pack(items, cols, rows = Infinity) {
  const placed = new Map();
  const free = (box) => ![...placed.values()].some((o) => overlaps(o, box));
  const rest = [];
  for (const item of items) {
    const box = item.pos && clamp({ ...item.pos, w: item.w, h: item.h }, cols, rows);
    if (box && free(box)) placed.set(item.id, box);
    else rest.push(item);
  }
  for (const { id, w, h } of rest) {
    for (let y = 0; !placed.has(id); y++) {
      if (rows !== Infinity && (y % rows) + h > rows) continue;
      for (let x = 0; x + w <= cols; x++) {
        if (!free({ x, y, w, h })) continue;
        placed.set(id, { x, y, w, h });
        break;
      }
    }
  }
  return placed;
}

// poe o item em `box` (mover ou redimensionar). Quem estava no caminho vai pro lugar
// liberado, na mesma posicao relativa, ou pra celula livre mais proxima dele.
export function place(placed, id, box, cols, rows = Infinity, fixed = new Set()) {
  const from = placed.get(id);
  const to = clamp(box, cols, rows);
  const hit = [...placed].filter(([other, b]) => other !== id && overlaps(b, to));
  if (hit.some(([other]) => fixed.has(other))) return null;
  const next = new Map(placed).set(id, to);
  for (const [other] of hit) next.delete(other);
  const free = (b) => ![...next.values()].some((o) => overlaps(o, b));
  const bottom = Math.max(...[...placed.values(), to].map((b) => b.y + b.h));
  // os maiores primeiro, pra nao sobrar so buraco pequeno
  for (const [other, b] of hit.sort((p, q) => q[1].w * q[1].h - p[1].w * p[1].h)) {
    const want = { x: b.x + from.x - to.x, y: b.y + from.y - to.y };
    const maxY = bottom + b.h + (rows === Infinity ? 0 : rows);
    let best = null;
    let bestDistance = Infinity;
    for (let y = 0; y <= maxY; y++) {
      if (rows !== Infinity && (y % rows) + b.h > rows) continue;
      for (let x = 0; x + b.w <= cols; x++) {
        const distance = Math.abs(x - want.x) + Math.abs(y - want.y);
        if (distance >= bestDistance || !free({ x, y, w: b.w, h: b.h })) continue;
        best = { x, y, w: b.w, h: b.h };
        bestDistance = distance;
      }
    }
    if (!best) return null;
    next.set(other, best);
  }
  return next;
}
