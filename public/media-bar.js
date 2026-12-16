import { api } from './api.js';
import { showToast } from './toast.js';
import { openAudioMixer } from './audio-mixer.js';

export function wireMediaBar() {
  document.querySelectorAll('.media-btn[data-action]').forEach((btn) => {
    btn.onclick = async () => {
      btn.classList.add('firing');
      setTimeout(() => btn.classList.remove('firing'), 150);
      try {
        await api(`/media/${btn.dataset.action}`, { method: 'POST' });
      } catch (e) {
        showToast(`Erro: ${e.message}`, false);
      }
    };
  });

  document.getElementById('open-audio-mixer').onclick = openAudioMixer;

  const shot = document.getElementById('take-screenshot');
  shot.onclick = async () => {
    shot.disabled = true;
    shot.classList.add('firing');
    try {
      const { snip, path } = await api('/screenshot', { method: 'POST' });
      showToast(snip ? 'Ferramenta de Captura aberta no PC.' : `Print salvo em ${path} e copiado.`);
    } catch (e) {
      showToast(`Erro no print: ${e.message}`, false);
    } finally {
      shot.disabled = false;
      shot.classList.remove('firing');
    }
  };
}
