import { CATEGORIES, searchActions } from './catalog.js';

export function renderActions(listEl, searchEl, onPick) {
  function draw() {
    listEl.textContent = '';
    const found = searchActions(searchEl.value);
    let any = false;
    for (const category of CATEGORIES) {
      const items = found.filter((a) => a.category === category);
      if (!items.length) continue;
      any = true;
      const cat = document.createElement('h3');
      cat.className = 'pe-action-cat';
      cat.textContent = category;
      listEl.appendChild(cat);
      for (const action of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pe-action';
        b.draggable = true;
        b.dataset.id = action.id;
        const icon = document.createElement('span');
        icon.className = 'pe-action-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = action.icon;
        const label = document.createElement('span');
        label.textContent = action.label;
        b.appendChild(icon);
        b.appendChild(label);
        b.addEventListener('click', () => onPick(action));
        b.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/rigdeck-action', action.id);
          e.dataTransfer.effectAllowed = 'copy';
        });
        listEl.appendChild(b);
      }
    }
    if (!any) {
      const p = document.createElement('p');
      p.className = 'pe-hint';
      p.textContent = 'Nenhuma ação encontrada.';
      listEl.appendChild(p);
    }
  }
  searchEl.oninput = draw;
  draw();
}
