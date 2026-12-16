const HOLD_MS = 220;
const SLOP_PX = 8;
const EDGE_PX = 40;
const SCROLL_STEP = 12;

export function enableTileDrag(grid, { start, over, end }) {
  let press = null;
  let drag = null;

  const forget = () => {
    clearTimeout(press?.timer);
    press = null;
  };

  const swallowClick = () => {
    const stop = (e) => {
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    grid.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => grid.removeEventListener('click', stop, { capture: true }), 400);
  };

  const moveDrag = (e) => {
    const { tile, ghost, offX, offY } = drag;
    ghost.style.left = `${(e.clientX - offX) / drag.zoom}px`;
    ghost.style.top = `${(e.clientY - offY) / drag.zoom}px`;
    over(tile, e.clientX - offX, e.clientY - offY, e.clientX, e.clientY);
    const rect = grid.getBoundingClientRect();
    if (e.clientX < rect.left + EDGE_PX) grid.scrollLeft -= SCROLL_STEP;
    else if (e.clientX > rect.right - EDGE_PX) grid.scrollLeft += SCROLL_STEP;
    if (e.clientY < rect.top + EDGE_PX) grid.scrollTop -= SCROLL_STEP;
    else if (e.clientY > rect.bottom - EDGE_PX) grid.scrollTop += SCROLL_STEP;
  };

  const startDrag = (e) => {
    const { tile, id, x, y } = press;
    const rect = tile.getBoundingClientRect();
    forget();
    tile.dispatchEvent(new Event('mouseleave'));
    tile.dispatchEvent(new Event('touchmove'));
    tile.setPointerCapture(id);
    const ghost = tile.cloneNode(true);
    // a grade pode estar encolhida: o fantasma encolhe junto
    const zoom = Number(tile.parentElement.style.zoom) || 1;
    ghost.classList.add('tile-ghost');
    Object.assign(ghost.style, {
      position: 'fixed',
      zoom,
      width: `${rect.width / zoom}px`,
      height: `${rect.height / zoom}px`,
      pointerEvents: 'none',
      zIndex: '60',
    });
    document.body.append(ghost);
    tile.classList.add('drag-source');
    document.body.classList.add('tile-dragging');
    navigator.vibrate?.(15);
    drag = { tile, pointerId: id, ghost, offX: x - rect.left, offY: y - rect.top, zoom };
    start();
    moveDrag(e);
  };

  const endDrag = async (commit) => {
    const { tile, ghost } = drag;
    drag = null;
    ghost.remove();
    tile.classList.remove('drag-source');
    document.body.classList.remove('tile-dragging');
    if (commit) swallowClick();
    await end(commit);
  };

  // sem isso o mouse arrasta a imagem do icone (drag nativo) e cancela a reordenacao
  grid.addEventListener('dragstart', (e) => e.preventDefault());

  grid.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag) return;
    const tile = e.target.closest('.tile[data-preset-id]');
    if (!tile) return;
    forget();
    // mouse (ou celular com uma pagina so) arrasta na hora; com paginas, o dedo
    // precisa segurar um instante pra nao brigar com o deslize entre elas
    const immediate = e.pointerType !== 'touch' || (grid.scrollWidth <= grid.clientWidth + 1 && grid.scrollHeight <= grid.clientHeight + 1);
    const p = { tile, id: e.pointerId, x: e.clientX, y: e.clientY, armed: immediate, timer: null };
    if (!immediate) {
      p.timer = setTimeout(() => {
        p.armed = true;
      }, HOLD_MS);
    }
    press = p;
  });

  window.addEventListener('pointermove', (e) => {
    if (drag) {
      if (e.pointerId === drag.pointerId) moveDrag(e);
      return;
    }
    if (!press || e.pointerId !== press.id) return;
    const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
    if (moved <= SLOP_PX) return;
    if (press.armed) startDrag(e);
    else forget();
  });

  window.addEventListener('pointerup', (e) => {
    if (drag) {
      if (e.pointerId === drag.pointerId) endDrag(true);
    } else if (press && e.pointerId === press.id) {
      forget();
    }
  });

  window.addEventListener('pointercancel', (e) => {
    if (drag) {
      if (e.pointerId === drag.pointerId) endDrag(false);
    } else if (press && e.pointerId === press.id) {
      forget();
    }
  });

  window.addEventListener(
    'touchmove',
    (e) => {
      if (drag || press?.armed) e.preventDefault();
    },
    { passive: false }
  );

  document.addEventListener('keydown', (e) => {
    if (drag && e.key === 'Escape') endDrag(false);
  });
}
