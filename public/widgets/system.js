import { getPref, setPref } from '../prefs.js';
import { clockText } from './clock-core.js';
import { icon, setIcon } from '../icons.js';
import { registerWidget, refreshWidgetTiles } from './registry.js';
import { api } from '../api.js';
import { showToast } from '../toast.js';
import { openModal } from '../picker.js';
import { weatherInfo, formatBps } from './weather-codes.js';

const CITY_KEY = 'rigdeck.weatherCity';
const WEATHER_HOURS = 12;
const WEATHER_MS = 600000;
const NETWORK_MS = 2000;
const NOW_PLAYING_MS = 3000;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function faceParts(face) {
  if (!face.firstElementChild) face.append(el('span', 'widget-value'), el('span', 'widget-sub'));
  return { value: face.children[0], sub: face.children[1] };
}

function tileFaces(type) {
  return [...document.querySelectorAll(`.widget-tile[data-widget-type="${type}"] .widget-face`)];
}

let micNow = null;
let micToggles = 0;
let micPending = 0;

function paintMicFace(face, mic) {
  const { value, sub } = faceParts(face);
  face.classList.add('widget-mic');
  face.classList.toggle('on', mic.available && !mic.muted);
  face.classList.toggle('off', mic.available && mic.muted);
  setIcon(value, mic.available && mic.muted ? 'mic-off' : 'mic');
  setText(sub, !mic.available ? 'Sem microfone' : mic.muted ? 'Mudo' : 'Ligado');
}

function paintAllMic() {
  if (!micNow) return;
  for (const face of tileFaces('mic')) paintMicFace(face, micNow);
}

async function toggleMic() {
  const prev = micNow;
  if (!prev?.available) return;
  micToggles++;
  micPending++;
  micNow = { ...prev, muted: !prev.muted };
  paintAllMic();
  try {
    await api('/audio/mic', { method: 'POST', body: JSON.stringify({ muted: micNow.muted }) });
  } catch (e) {
    if (micPending === 1) micNow = prev;
    paintAllMic();
    showToast(`Erro no microfone: ${e.message}`, false);
  } finally {
    micPending--;
  }
}

registerWidget({
  type: 'mic',
  label: 'Microfone',
  icon: 'mic',
  category: 'Sistema',
  description: 'Liga e desliga o mudo do microfone num toque',
  poll: {
    ms: 1500,
    fetch: async () => {
      const started = micToggles;
      const { mic } = await api('/audio');
      if (!micPending && started === micToggles) micNow = mic;
      return micNow;
    },
  },
  renderTile: (face) => {
    if (micNow) paintMicFace(face, micNow);
  },
  onTap: toggleMic,
});

function askCity(current) {
  const modal = openModal('Clima', 'Cidade para a previsão.');
  const input = el('input', 'picker-search');
  input.type = 'text';
  input.placeholder = 'Ex: São Paulo';
  input.setAttribute('aria-label', 'Cidade');
  input.value = current || getPref(CITY_KEY) || '';
  const cancel = el('button', 'btn-ghost', 'CANCELAR');
  cancel.type = 'button';
  cancel.onclick = () => modal.finish(null);
  const ok = el('button', 'btn-solid', current ? 'SALVAR' : 'ADICIONAR');
  ok.type = 'button';
  const submit = () => {
    const city = chosen ?? input.value.trim();
    if (city) setPref(CITY_KEY, city);
    modal.finish(city || null);
  };
  ok.onclick = submit;
  input.onkeydown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    submit();
  };
  const picker = el('div', 'trigger-picker');
  const list = el('div', 'trigger-suggestions');
  list.hidden = true;
  picker.append(input, list);
  let chosen = current && current.includes('@') ? current : null;
  if (input.value.includes('@')) {
    chosen = input.value;
    input.value = cityName(input.value);
  }
  let timer;
  let seq = 0;
  input.oninput = () => {
    chosen = null;
    clearTimeout(timer);
    const mine = ++seq;
    timer = setTimeout(async () => {
      const q = input.value.trim();
      const found = q.length < 2 ? [] : await api(`/widgets/weather/cities?q=${encodeURIComponent(q)}`).catch(() => []);
      if (mine !== seq) return;
      list.replaceChildren(
        ...found.map((c) => {
          const row = el('div', 'trigger-suggestion', c.label);
          row.onclick = () => {
            chosen = c.value;
            input.value = c.label;
            list.hidden = true;
          };
          return row;
        })
      );
      list.hidden = !found.length;
    }, 300);
  };
  modal.body.append(picker);
  modal.footer.append(cancel, ok);
  input.focus();
  return modal.result;
}

const cityName = (city) => city.split('@')[0];
const weatherPath = (city) => `/widgets/weather?city=${encodeURIComponent(city)}`;
const weatherByCity = new Map();
const weatherLoading = new Set();

const dayName = (date) => new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');

function dayRows(days) {
  return days.map((d) => {
    const row = el('span', 'weather-day');
    row.append(
      el('span', '', dayName(d.date)),
      el('span', '', weatherInfo(d.code).emoji),
      el('span', 'weather-day-rain', `💧${d.rainChance}%`),
      el('span', '', `${d.min}° / ${d.max}°`)
    );
    return row;
  });
}

function paintWeatherTile(face, weather) {
  const { value, sub } = faceParts(face);
  setText(sub, cityName(face.dataset.city));
  if (!weather) return setText(value, 'Sem dados');
  setText(value, `${Math.round(weather.current.temp)}° ${weatherInfo(weather.current.code, weather.current.isDay).emoji}`);
  // so aparece nos botoes largos e grandes (ver CSS)
  if (!weather.details) return;
  let extra = face.querySelector('.weather-extra');
  if (!extra) face.append((extra = el('span', 'weather-extra')));
  const d = weather.details;
  // no botao grande: hoje e os proximos 3 dias; o resto aparece ao clicar
  const today = weather.days?.[0];
  const range = today ? `\n${today.min}° / ${today.max}°` : '';
  const forecast = el('span', 'weather-forecast');
  forecast.append(...dayRows((weather.days ?? []).slice(1, 4)));
  extra.replaceChildren(
    el('span', 'weather-now', `Sensação ${d.feelsLike}° · 💧${d.humidity}% · 💨${d.wind} km/h`),
    el('span', 'weather-condition', `${weatherInfo(weather.current.code, weather.current.isDay).label}${range}`),
    forecast
  );
}

// data e hora da cidade, opcional (menu do botao direito)
function paintWeatherClock(face, preset) {
  let clock = face.querySelector('.weather-clock');
  // classe em vez de :has(), que navegador de celular antigo ignora
  face.classList.toggle('has-clock', !!preset.widget?.options?.clock);
  if (!preset.widget?.options?.clock) return clock?.remove();
  faceParts(face); // o relogio vem depois de temperatura e cidade
  if (!clock) {
    face.append((clock = el('span', 'weather-clock')));
    clock.append(el('span', 'weather-date'), el('span', 'weather-time'));
  }
  const { time, date } = clockText(new Date(), weatherByCity.get(face.dataset.city)?.timezone, { numeric: true });
  setText(clock.children[0], date);
  setText(clock.children[1], time);
}

function paintWeatherFaces(city) {
  for (const face of tileFaces('weather')) {
    if (face.dataset.city === city) paintWeatherTile(face, weatherByCity.get(city));
  }
}

async function loadWeather(city) {
  if (weatherLoading.has(city)) return;
  weatherLoading.add(city);
  try {
    weatherByCity.set(city, await api(weatherPath(city)));
  } catch {
    weatherByCity.set(city, null);
  } finally {
    weatherLoading.delete(city);
  }
  paintWeatherFaces(city);
}

function hourLabel(time) {
  return time.slice(-5);
}

function isDayAt(time) {
  const hour = Number(time.slice(-5, -3));
  return hour >= 6 && hour < 18;
}

function openWeatherPanel(host, preset) {
  host.classList.add('widget-col');
  const city = preset.widget?.options?.city ?? '';
  const current = el('div', 'widget-big');
  const strip = el('div', 'weather-hours');
  const tomorrow = el('div', 'widget-sub');
  const details = el('div', 'weather-details');
  const days = el('div', 'weather-week');
  host.append(current, details, strip, tomorrow, days);

  const show = (weather) => {
    if (!weather) {
      current.textContent = 'Sem dados';
      strip.replaceChildren();
      tomorrow.textContent = '';
      return;
    }
    current.textContent = `${Math.round(weather.current.temp)}° ${weatherInfo(weather.current.code, weather.current.isDay).emoji}`;
    strip.replaceChildren(
      ...weather.hours.slice(0, WEATHER_HOURS).map((h) => {
        const item = el('div', 'weather-hour');
        item.append(
          el('span', 'weather-hour-time', hourLabel(h.time)),
          el('span', 'weather-hour-icon', weatherInfo(h.code, isDayAt(h.time)).emoji),
          el('span', 'weather-hour-temp', `${Math.round(h.temp)}°`)
        );
        return item;
      })
    );
    const d = weather.details;
    if (d) {
      details.replaceChildren(
        ...[
          ['Sensação', `${d.feelsLike}°`],
          ['Umidade', `${d.humidity}%`],
          ['Vento', `${d.wind} km/h`],
          ['Chance de chuva', `${d.rainChance}%`],
          ['Nascer do sol', d.sunrise],
          ['Pôr do sol', d.sunset],
        ].map(([label, text]) => {
          const item = el('div', 'weather-detail');
          item.append(el('span', 'weather-hour-time', label), el('strong', '', text));
          return item;
        })
      );
      days.replaceChildren(...dayRows(weather.days));
    }
    const next = weather.tomorrow;
    tomorrow.textContent = `Amanhã: ${Math.round(next.max)}° / ${Math.round(next.min)}° ${weatherInfo(next.code).emoji}`;
  };

  const change = el('button', 'btn-ghost small', 'TROCAR CIDADE');
  change.type = 'button';
  change.onclick = async () => {
    const next = await askCity(city);
    if (next === null) return;
    try {
      const widget = { ...preset.widget, options: { ...preset.widget.options, city: next } };
      await api(`/presets/${preset.id}`, { method: 'PUT', body: JSON.stringify({ widget }) });
      preset.widget = widget;
      setPref(CITY_KEY, next);
      refreshWidgetTiles();
      host.replaceChildren();
      openWeatherPanel(host, preset);
      showToast(`Cidade trocada para ${cityName(next)}.`);
    } catch (e) {
      showToast(`Erro trocando cidade: ${e.message}`, false);
    }
  };
  host.append(change);

  api(weatherPath(city)).then(show, () => show(null));
}

registerWidget({
  type: 'weather',
  label: 'Clima',
  icon: 'cloud-sun',
  category: 'Dia a dia',
  description: 'Temperatura e próximas horas',
  onAdd: async () => {
    const city = await askCity();
    return city === null ? null : { city };
  },
  poll: {
    ms: WEATHER_MS,
    fetch: () => {
      const cities = new Set(tileFaces('weather').map((face) => face.dataset.city).filter(Boolean));
      return Promise.all([...cities].map(loadWeather));
    },
  },
  renderTile: (face, _data, preset) => {
    const city = preset.widget?.options?.city ?? '';
    face.dataset.city = city;
    if (weatherByCity.has(city)) paintWeatherTile(face, weatherByCity.get(city));
    else loadWeather(city);
    paintWeatherClock(face, preset);
  },
  tick: (face, preset) => paintWeatherClock(face, preset),
  openPanel: openWeatherPanel,
});

function paintNetwork(face, net) {
  const { value, sub } = faceParts(face);
  setIcon(value, 'arrow-down', formatBps(net.downBps));
  setIcon(sub, 'arrow-up', formatBps(net.upBps));
}

function openNetworkPanel(host) {
  host.classList.add('widget-col');
  const down = el('div', 'widget-big');
  const up = el('div', 'widget-big');
  const wifi = el('div', 'widget-sub');
  host.append(down, up, wifi);

  const show = (net) => {
    setIcon(down, 'arrow-down', formatBps(net.downBps));
    setIcon(up, 'arrow-up', formatBps(net.upBps));
    if (net.ssid == null) return setText(wifi, 'Cabo');
    setText(wifi, [net.ssid, net.signal != null && `${net.signal}%`].filter(Boolean).join(' · '));
  };
  const refresh = () => {
    if (document.hidden) return;
    api('/widgets/network').then(show, () => setText(wifi, 'Sem dados'));
  };

  refresh();
  const timer = setInterval(refresh, NETWORK_MS);
  return () => clearInterval(timer);
}

registerWidget({
  type: 'network',
  label: 'Rede',
  icon: 'wifi',
  category: 'Sistema',
  description: 'Velocidade de download e upload',
  poll: { ms: NETWORK_MS, fetch: () => api('/widgets/network') },
  renderTile: (face, net) => {
    if (net) paintNetwork(face, net);
  },
  openPanel: openNetworkPanel,
});

function setCover(img, np) {
  const key = np?.title ? `${np.title}|${np.artist ?? ''}` : '';
  if (img.dataset.key === key) return;
  img.dataset.key = key;
  img.hidden = !key;
  if (key) img.src = `/api/media/cover?t=${encodeURIComponent(key)}`;
}

function coverImg(className) {
  const img = el('img', className);
  img.alt = '';
  img.onerror = () => {
    img.hidden = true;
  };
  return img;
}

const mmss = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// posicao atual: a ultima lida mais o tempo que passou desde a leitura
function musicTime(np) {
  if (!np?.title || !(np.duration > 0)) return null;
  np.at ??= Date.now();
  const position = Math.min(np.duration, np.position + (np.playing ? (Date.now() - np.at) / 1000 : 0));
  return { ratio: position / np.duration, position: mmss(position), duration: mmss(np.duration) };
}

// clicar na barra pula pra aquele ponto; devolve o np ja na posicao nova
async function seek(np, ratio) {
  if (!musicTime(np)) return;
  np.position = ratio * np.duration;
  np.at = Date.now();
  try {
    await api('/media/seek', { method: 'POST', body: JSON.stringify({ position: Math.round(np.position) }) });
  } catch (e) {
    showToast(`Erro: ${e.message}`, false);
  }
}

function progressBar(current) {
  const box = el('span', 'music-time');
  const bar = el('span', 'music-progress');
  bar.append(el('span', 'music-progress-fill'));
  box.append(el('span', 'music-position'), bar, el('span', 'music-duration'));
  for (const type of ['pointerdown', 'mousedown', 'touchstart']) {
    bar.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  }
  bar.addEventListener('click', (e) => {
    e.stopPropagation();
    const rect = bar.getBoundingClientRect();
    seek(current(), Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
  });
  return box;
}

function paintProgress(box, np) {
  const time = musicTime(np);
  box.style.visibility = time ? '' : 'hidden';
  if (!time) return;
  setText(box.children[0], time.position);
  box.children[1].firstElementChild.style.width = `${time.ratio * 100}%`;
  setText(box.children[2], time.duration);
}

// botoes dentro do tile: o toque neles nao pode abrir o painel nem arrastar o tile
function tileControls(face) {
  const controls = el('span', 'music-controls');
  for (const [action, name, label] of [['PREV', 'skip-back', 'Faixa anterior'], ['PLAY_PAUSE', 'play', 'Play/Pause'], ['NEXT', 'skip-forward', 'Próxima faixa']]) {
    const button = setIcon(el('span', 'music-control'), name);
    button.setAttribute('role', 'button');
    button.setAttribute('aria-label', label);
    for (const type of ['pointerdown', 'mousedown', 'touchstart']) {
      button.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    }
    button.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await api(`/media/${action}`, { method: 'POST' });
        setTimeout(() => api('/media/now-playing').then((np) => paintMusic(face, np), () => {}), 300);
      } catch (err) {
        showToast(`Erro: ${err.message}`, false);
      }
    });
    controls.append(button);
  }
  return controls;
}

function paintMusic(face, np) {
  if (!face.firstElementChild) {
    face.append(coverImg('music-tile-cover'), el('span', 'music-tile-title'), el('span', 'music-tile-artist'), progressBar(() => face.np), tileControls(face));
  }
  const [img, title, artist, progress, controls] = face.children;
  face.np = np;
  setCover(img, np);
  setText(title, np?.title || 'Nada tocando');
  setText(artist, np?.title ? (np.artist ?? '') : '');
  paintProgress(progress, np);
  const playing = String(!!np?.playing);
  if (controls.dataset.playing !== playing) {
    controls.dataset.playing = playing;
    setIcon(controls.children[1], np?.playing ? 'pause' : 'play');
  }
}

// o tempo anda sozinho entre uma leitura e outra
setInterval(() => {
  if (document.hidden) return;
  for (const face of tileFaces('music')) {
    if (face.np) paintProgress(face.children[3], face.np);
  }
}, 1000);

function openMusicPanel(host) {
  host.classList.add('widget-col');
  const cover = coverImg('music-cover');
  const title = el('div', 'music-panel-title');
  const artist = el('div', 'widget-sub');
  const progress = progressBar(() => np);
  const prev = setIcon(el('button', 'btn-ghost icon-only'), 'skip-back');
  prev.type = 'button';
  prev.setAttribute('aria-label', 'Faixa anterior');
  const toggle = setIcon(el('button', 'btn-solid icon-only'), 'play');
  toggle.type = 'button';
  toggle.setAttribute('aria-label', 'Play/Pause');
  const next = setIcon(el('button', 'btn-ghost icon-only'), 'skip-forward');
  next.type = 'button';
  next.setAttribute('aria-label', 'Próxima faixa');
  const controls = el('div', 'widget-actions');
  controls.append(prev, toggle, next);
  host.append(cover, title, artist, progress, controls);

  let np = null;
  let raf = 0;

  const frame = () => {
    paintProgress(progress, np);
    raf = requestAnimationFrame(frame);
  };

  const paint = (data) => {
    np = data;
    setCover(cover, np);
    setText(title, np?.title || 'Nada tocando');
    setText(artist, np?.title ? (np.artist ?? '') : '');
    setIcon(toggle, np?.playing ? 'pause' : 'play');
  };
  const refresh = () => {
    if (document.hidden) return;
    api('/media/now-playing').then(paint, () => setText(title, 'Sem dados'));
  };
  const act = async (action) => {
    try {
      await api(`/media/${action}`, { method: 'POST' });
      setTimeout(refresh, 300);
    } catch (e) {
      showToast(`Erro: ${e.message}`, false);
    }
  };
  prev.onclick = () => act('PREV');
  toggle.onclick = () => act('PLAY_PAUSE');
  next.onclick = () => act('NEXT');

  refresh();
  const timer = setInterval(refresh, NOW_PLAYING_MS);
  raf = requestAnimationFrame(frame);
  return () => {
    clearInterval(timer);
    cancelAnimationFrame(raf);
  };
}

registerWidget({
  type: 'music',
  label: 'Música',
  icon: 'music',
  category: 'Dia a dia',
  description: 'O que está tocando, com capa',
  poll: { ms: NOW_PLAYING_MS, fetch: () => api('/media/now-playing') },
  renderTile: (face, np) => paintMusic(face, np),
  openPanel: openMusicPanel,
});

let outputNow = null;

function paintOutputFace(face, devices) {
  const { value, sub } = faceParts(face);
  const output = devices.render.find((d) => d.default);
  if (!output) return setText(value, 'Sem saída');
  setText(value, output.name.split(' (')[0]);
  setText(sub, output.apo ? 'EQ ativo' : 'EQ inativo');
}

function paintAllOutput() {
  if (!outputNow) return;
  for (const face of tileFaces('output')) paintOutputFace(face, outputNow);
}

async function setDefaultOutput(id, name) {
  try {
    await api('/audio/devices/default', { method: 'POST', body: JSON.stringify({ id, flow: 'render' }) });
    outputNow = await api('/audio/devices');
  } catch (e) {
    showToast(`Erro trocando saída: ${e.message}`, false);
    return false;
  }
  paintAllOutput();
  showToast(`Saída: ${name}`);
  return true;
}

function openOutputPanel(host) {
  host.classList.add('widget-col');
  const choices = el('div', 'output-choices');
  host.append(choices);

  const paintChoices = (devices) => {
    choices.replaceChildren(
      ...devices.render.map((d) => {
        const btn = el('button', d.default ? 'btn-solid' : 'btn-ghost', d.name);
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(d.default));
        btn.onclick = async () => {
          if (await setDefaultOutput(d.id, d.name)) paintChoices(outputNow);
        };
        return btn;
      })
    );
  };
  api('/audio/devices').then(paintChoices, () => showToast('Erro lendo saídas', false));
}

registerWidget({
  type: 'output',
  label: 'Saída de som',
  icon: 'volume-1',
  category: 'Sistema',
  description: 'Troca entre fone e caixa num toque',
  poll: {
    ms: 5000,
    fetch: async () => {
      outputNow = await api('/audio/devices');
      return outputNow;
    },
  },
  renderTile: (face) => {
    if (outputNow) paintOutputFace(face, outputNow);
  },
  openPanel: openOutputPanel,
});
