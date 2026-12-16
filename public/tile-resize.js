// redimensionar puxando a borda direita, a de baixo ou o canto
export function addHandles(tile) {
  for (const edge of ['e', 's', 'se']) {
    const handle = document.createElement('span');
    handle.className = `resize-handle resize-${edge}`;
    handle.dataset.edge = edge;
    // nao deixa o toque na borda virar clique, "segurar pra fechar" ou arrasto
    for (const type of ['mousedown', 'touchstart', 'click']) {
      handle.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    }
    tile.append(handle);
  }
}

export function enableTileResize(grid, { resize, end }) {
  let active = null;

  grid.addEventListener(
    'pointerdown',
    (e) => {
      const handle = e.target.closest('.resize-handle');
      if (!handle || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      active = { tile: handle.parentElement, edge: handle.dataset.edge, id: e.pointerId };
      document.body.classList.add('tile-resizing');
    },
    { capture: true }
  );

  window.addEventListener('pointermove', (e) => {
    if (active && e.pointerId === active.id) resize(active.tile, active.edge, e.clientX, e.clientY);
  });

  const finish = async (e, commit) => {
    if (!active || e.pointerId !== active.id) return;
    active = null;
    document.body.classList.remove('tile-resizing');
    // o clique que o navegador dispara ao soltar nao pode abrir o app
    const stop = (click) => {
      click.stopImmediatePropagation();
      click.preventDefault();
    };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 100);
    await end(commit);
  };
  window.addEventListener('pointerup', (e) => finish(e, true));
  window.addEventListener('pointercancel', (e) => finish(e, false));
}
