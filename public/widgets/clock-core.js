// formatacao de data e hora num fuso ('' = hora local do aparelho)
export function clockText(now, zone = '', { seconds = false, long = false, numeric = false } = {}) {
  const timeZone = zone || undefined;
  const time = new Intl.DateTimeFormat('pt-BR', { timeZone, hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }) }).format(now);
  const style = long
    ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
    : { weekday: 'short', day: numeric ? '2-digit' : 'numeric', month: numeric ? '2-digit' : 'short' };
  const date = new Intl.DateTimeFormat('pt-BR', { timeZone, ...style }).format(now).replace(/\./g, '');
  return { time, date };
}

export const zoneName = (zone) => (zone ? zone.split('/').pop().replace(/_/g, ' ') : 'Hora local');
