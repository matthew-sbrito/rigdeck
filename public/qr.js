import { api } from './api.js';
import { showToast } from './toast.js';

const dialog = document.getElementById('qr-dialog');
const list = document.getElementById('qr-list');

const button = document.getElementById('show-qr');

// o botao so faz sentido no PC: mouse e acesso pelo proprio computador
// (pelo cabo USB o celular tambem chega como local, por isso o teste do ponteiro)
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  api('/client').then(({ local }) => (button.hidden = !local), () => {});
}

// clique no fundo escuro fecha: o alvo e o proprio dialog e o ponto cai fora da caixa
dialog.addEventListener('click', (e) => {
  if (e.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
  if (!inside) dialog.close();
});

button.onclick = async () => {
  try {
    const entries = await api('/connect');
    list.replaceChildren(
      ...entries.map((e) => {
        const item = document.createElement('figure');
        item.innerHTML = e.svg;
        const caption = document.createElement('figcaption');
        caption.textContent = `${e.name}: ${e.url}`;
        item.append(caption);
        return item;
      })
    );
    if (!entries.length) list.textContent = 'Nenhuma rede encontrada.';
    dialog.showModal();
  } catch (e) {
    showToast(`Erro gerando QR: ${e.message}`, false);
  }
};
