export interface Forecast {
  city: string;
  timezone?: string;
  current: { temp: number; code: number; isDay: boolean };
  hours: Array<{ time: string; temp: number; code: number }>;
  tomorrow: { max: number; min: number; code: number };
  details?: { feelsLike: number; humidity: number; wind: number; rainChance: number; sunrise: string; sunset: string };
  days?: Array<{ date: string; max: number; min: number; code: number; rainChance: number }>;
}

interface OpenMeteoForecast {
  timezone?: string;
  utc_offset_seconds?: number;
  current: {
    temperature_2m: number;
    weather_code: number;
    is_day: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
  };
  hourly: { time: string[]; temperature_2m: number[]; weather_code: number[] };
  daily: {
    time?: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    weather_code: number[];
    precipitation_probability_max?: number[];
    sunrise?: string[];
    sunset?: string[];
  };
}

interface Geo {
  name: string;
  latitude: number;
  longitude: number;
}

const SAO_PAULO_OFFSET = '-03:00';
const FORECAST_TTL_MS = 10 * 60 * 1000;
const HOURS_SHOWN = 12;

const geoCache = new Map<string, Geo>();
const forecastCache = new Map<string, { at: number; forecast: Forecast }>();

function offsetOf(seconds?: number): string {
  if (seconds === undefined) return SAO_PAULO_OFFSET;
  const abs = Math.abs(seconds);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${seconds < 0 ? '-' : '+'}${pad(Math.floor(abs / 3600))}:${pad((abs % 3600) / 60)}`;
}

function extras({ current, daily }: OpenMeteoForecast): Pick<Forecast, 'details' | 'days'> {
  if (!daily.time) return {};
  const rain = daily.precipitation_probability_max ?? [];
  return {
    details: {
      feelsLike: Math.round(current.apparent_temperature ?? current.temperature_2m),
      humidity: Math.round(current.relative_humidity_2m ?? 0),
      wind: Math.round(current.wind_speed_10m ?? 0),
      rainChance: rain[0] ?? 0,
      sunrise: daily.sunrise?.[0]?.slice(11, 16) ?? '',
      sunset: daily.sunset?.[0]?.slice(11, 16) ?? '',
    },
    days: daily.time.map((date, i) => ({
      date,
      max: Math.round(daily.temperature_2m_max[i]),
      min: Math.round(daily.temperature_2m_min[i]),
      code: daily.weather_code[i],
      rainChance: rain[i] ?? 0,
    })),
  };
}

export function shapeForecast(json: OpenMeteoForecast, now: Date): Omit<Forecast, 'city'> {
  const { time, temperature_2m, weather_code } = json.hourly;
  const start = time.findIndex((t) => Date.parse(`${t}${offsetOf(json.utc_offset_seconds)}`) >= now.getTime());
  const hours = time.slice(start, start + HOURS_SHOWN).map((t, i) => ({
    time: `${t.slice(11, 13)}:00`,
    temp: Math.round(temperature_2m[start + i]),
    code: weather_code[start + i],
  }));
  return {
    current: {
      temp: Math.round(json.current.temperature_2m),
      code: json.current.weather_code,
      isDay: json.current.is_day === 1,
    },
    hours,
    ...(json.timezone && { timezone: json.timezone }),
    ...extras(json),
    tomorrow: {
      max: Math.round(json.daily.temperature_2m_max[1]),
      min: Math.round(json.daily.temperature_2m_min[1]),
      code: json.daily.weather_code[1],
    },
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function searchCities(query: string): Promise<Array<{ label: string; value: string }>> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=pt&format=json`;
  const json = await fetchJson<{ results?: Array<Geo & { admin1?: string; country?: string }> }>(url);
  return (json.results ?? []).map((r) => ({
    label: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
    value: `${r.name}@${r.latitude.toFixed(4)},${r.longitude.toFixed(4)}`,
  }));
}

// "Nome@lat,lon" vem da lista de sugestoes e evita pegar a cidade homonima errada
export function parseCity(city: string): Geo | null {
  const m = /^(.+)@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(city);
  return m ? { name: m[1], latitude: Number(m[2]), longitude: Number(m[3]) } : null;
}

async function geocode(city: string): Promise<Geo> {
  const exact = parseCity(city);
  if (exact) return exact;
  const key = city.toLowerCase();
  const cached = geoCache.get(key);
  if (cached) return cached;
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=pt&format=json`;
  const json = await fetchJson<{ results?: Geo[] }>(url);
  const geo = json.results?.[0];
  if (!geo) throw new Error('cidade nao encontrada');
  geoCache.set(key, geo);
  return geo;
}

export async function getWeather(city: string): Promise<Forecast> {
  const key = city.toLowerCase();
  const cached = forecastCache.get(key);
  if (cached && Date.now() - cached.at < FORECAST_TTL_MS) return cached.forecast;
  const geo = await geocode(city);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${geo.latitude}&longitude=${geo.longitude}` +
    '&current=temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m&hourly=temperature_2m,weather_code' +
    '&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=7';
  const json = await fetchJson<OpenMeteoForecast>(url);
  const forecast: Forecast = { city: geo.name, ...shapeForecast(json, new Date()) };
  forecastCache.set(key, { at: Date.now(), forecast });
  return forecast;
}
