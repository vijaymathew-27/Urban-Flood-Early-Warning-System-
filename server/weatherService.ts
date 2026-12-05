import { store } from './store.js';
import { riskEngine } from './riskEngine.js';
import { LocationRecord } from './types.js';

const OPEN_METEO_BASE = 'https://api.open-meteo.com/v1';

interface WmoInfo {
  text: string;
  icon: string;
}

const WMO_MAP: Record<number, WmoInfo> = {
  0: { text: 'Clear', icon: '//cdn.weatherapi.com/weather/64x64/day/113.png' },
  1: { text: 'Mostly Clear', icon: '//cdn.weatherapi.com/weather/64x64/day/116.png' },
  2: { text: 'Partly Cloudy', icon: '//cdn.weatherapi.com/weather/64x64/day/116.png' },
  3: { text: 'Overcast', icon: '//cdn.weatherapi.com/weather/64x64/day/122.png' },
  45: { text: 'Fog', icon: '//cdn.weatherapi.com/weather/64x64/day/248.png' },
  48: { text: 'Fog', icon: '//cdn.weatherapi.com/weather/64x64/day/248.png' },
  51: { text: 'Light Drizzle', icon: '//cdn.weatherapi.com/weather/64x64/day/266.png' },
  53: { text: 'Moderate Drizzle', icon: '//cdn.weatherapi.com/weather/64x64/day/266.png' },
  55: { text: 'Heavy Drizzle', icon: '//cdn.weatherapi.com/weather/64x64/day/296.png' },
  61: { text: 'Light rain', icon: '//cdn.weatherapi.com/weather/64x64/day/296.png' },
  63: { text: 'Moderate rain', icon: '//cdn.weatherapi.com/weather/64x64/day/302.png' },
  65: { text: 'Heavy rain', icon: '//cdn.weatherapi.com/weather/64x64/day/308.png' },
  80: { text: 'Light shower', icon: '//cdn.weatherapi.com/weather/64x64/day/353.png' },
  81: { text: 'Moderate shower', icon: '//cdn.weatherapi.com/weather/64x64/day/356.png' },
  82: { text: 'Heavy shower', icon: '//cdn.weatherapi.com/weather/64x64/day/359.png' },
  95: { text: 'Thunderstorm', icon: '//cdn.weatherapi.com/weather/64x64/day/389.png' },
  96: { text: 'Thunderstorm', icon: '//cdn.weatherapi.com/weather/64x64/day/389.png' },
  99: { text: 'Severe Thunderstorm', icon: '//cdn.weatherapi.com/weather/64x64/day/389.png' },
};

function mapWmo(code?: number | null): WmoInfo {
  if (code === undefined || code === null) {
    return { text: 'Cloudy', icon: '//cdn.weatherapi.com/weather/64x64/day/119.png' };
  }
  return WMO_MAP[code] || { text: 'Cloudy', icon: '//cdn.weatherapi.com/weather/64x64/day/119.png' };
}

async function fetchWithTimeout(url: string, timeoutMs = 5000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function generateMockWeatherPayload(
  lat: number,
  lon: number,
  locationName?: string | null
) {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const formatDate = (d: Date) =>
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const localTime = `${formatDate(now)} ${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}`;

  const d1 = new Date(now.getTime() + 86_400_000);
  const d2 = new Date(now.getTime() + 2 * 86_400_000);

  return {
    location: {
      name: locationName || `Monitored Station (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
      region: 'Urban Watershed',
      country: 'India',
      lat,
      lon,
      localtime: localTime,
    },
    current: {
      temperature: 24.0,
      humidity: 82,
      rainfall: 12.0,
      windSpeed: 15.0,
      condition: 'Light rain',
      icon: '//cdn.weatherapi.com/weather/64x64/day/296.png',
      isDay: 1,
      lastUpdated: localTime,
    },
    forecast: [
      {
        date: formatDate(now),
        maxTemp: 28.0,
        minTemp: 22.0,
        avgTemp: 25.0,
        rainfall: 14.5,
        chanceOfRain: 85,
        windSpeed: 16.0,
        condition: 'Light rain',
        icon: '//cdn.weatherapi.com/weather/64x64/day/296.png',
      },
      {
        date: formatDate(d1),
        maxTemp: 29.5,
        minTemp: 21.5,
        avgTemp: 25.5,
        rainfall: 8.0,
        chanceOfRain: 60,
        windSpeed: 12.0,
        condition: 'Patchy rain nearby',
        icon: '//cdn.weatherapi.com/weather/64x64/day/176.png',
      },
      {
        date: formatDate(d2),
        maxTemp: 31.0,
        minTemp: 23.0,
        avgTemp: 27.0,
        rainfall: 2.5,
        chanceOfRain: 30,
        windSpeed: 10.0,
        condition: 'Partly Cloudy',
        icon: '//cdn.weatherapi.com/weather/64x64/day/116.png',
      },
    ],
    status: 'DEMO DATA',
    is_mock: true,
  };
}

export async function getWeatherForCoordinates(
  lat: number,
  lon: number,
  locationName?: string | null
) {
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new Error('Invalid coordinates');
  }

  const useMock = String(process.env.USE_MOCK_DATA || '').toLowerCase() === 'true';
  if (useMock) {
    const mock = generateMockWeatherPayload(lat, lon, locationName);
    return {
      ...mock,
      estimated_flood_risk: riskEngine.calculateFromWeatherDict(mock),
    };
  }

  const timeoutMs = Number(process.env.WEATHER_API_TIMEOUT_SECONDS || 5) * 1000;
  const apiKey = (process.env.WEATHER_API_KEY || '').trim();

  if (apiKey) {
    try {
      const baseUrl =
        (process.env.WEATHERAPI_BASE_URL || process.env.WEATHER_API_BASE_URL || 'https://api.weatherapi.com/v1').replace(/\/+$/, '');
      const url = `${baseUrl}/forecast.json?key=${encodeURIComponent(apiKey)}&q=${lat},${lon}&days=3&aqi=no&alerts=no`;
      const res = await fetchWithTimeout(url, timeoutMs);
      if (res.ok) {
        const raw = (await res.json()) as any;
        const locRaw = raw.location || {};
        const currRaw = raw.current || {};
        const forecastRaw = raw.forecast?.forecastday || [];

        const payload = {
          location: {
            name: locationName || locRaw.name || 'Monitored Zone',
            region: locRaw.region || '',
            country: locRaw.country || '',
            lat: locRaw.lat ?? lat,
            lon: locRaw.lon ?? lon,
            localtime: locRaw.localtime || '',
          },
          current: {
            temperature: currRaw.temp_c !== undefined ? Math.round(currRaw.temp_c * 10) / 10 : null,
            humidity: currRaw.humidity ?? 0,
            rainfall: Math.round((currRaw.precip_mm ?? 0) * 10) / 10,
            windSpeed: Math.round((currRaw.wind_kph ?? 0) * 10) / 10,
            condition: currRaw.condition?.text || 'Clear',
            icon: currRaw.condition?.icon || null,
            isDay: currRaw.is_day ?? 1,
            lastUpdated: currRaw.last_updated || '',
          },
          forecast: forecastRaw.map((day: any) => ({
            date: day.date,
            maxTemp: Math.round((day.day?.maxtemp_c ?? 0) * 10) / 10,
            minTemp: Math.round((day.day?.mintemp_c ?? 0) * 10) / 10,
            avgTemp: Math.round((day.day?.avgtemp_c ?? 0) * 10) / 10,
            rainfall: Math.round((day.day?.totalprecip_mm ?? 0) * 10) / 10,
            chanceOfRain: day.day?.daily_chance_of_rain ?? 0,
            windSpeed: Math.round((day.day?.maxwind_kph ?? 0) * 10) / 10,
            condition: day.day?.condition?.text || 'Partly Cloudy',
            icon: day.day?.condition?.icon || null,
          })),
          status: 'LIVE DATA',
          is_mock: false,
        };
        return {
          ...payload,
          estimated_flood_risk: riskEngine.calculateFromWeatherDict(payload),
        };
      }
    } catch {
      // Fall through to keyless Open-Meteo
    }
  }

  // Keyless live weather via Open-Meteo
  try {
    const omUrl =
      `${OPEN_METEO_BASE}/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m,is_day` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,weather_code` +
      `&forecast_days=3&timezone=auto`;
    const res = await fetchWithTimeout(omUrl, timeoutMs);
    if (res.ok) {
      const om = (await res.json()) as any;
      const curr = om.current || {};
      const daily = om.daily || {};
      const wmo = mapWmo(curr.weather_code);
      const rainMm = Number(curr.rain ?? curr.precipitation ?? 0) || 0;

      const times: string[] = daily.time || [];
      const forecast = times.map((dateStr: string, idx: number) => {
        const dMax = Number(daily.temperature_2m_max?.[idx] ?? 28);
        const dMin = Number(daily.temperature_2m_min?.[idx] ?? 20);
        const dCode = daily.weather_code?.[idx];
        const dWmo = mapWmo(dCode);
        return {
          date: dateStr,
          maxTemp: Math.round(dMax * 10) / 10,
          minTemp: Math.round(dMin * 10) / 10,
          avgTemp: Math.round(((dMax + dMin) / 2) * 10) / 10,
          rainfall: Math.round(Number(daily.precipitation_sum?.[idx] ?? 0) * 10) / 10,
          chanceOfRain: Math.round(Number(daily.precipitation_probability_max?.[idx] ?? 0)),
          windSpeed: Math.round(Number(daily.wind_speed_10m_max?.[idx] ?? 10) * 10) / 10,
          condition: dWmo.text,
          icon: dWmo.icon,
        };
      });

      const payload = {
        location: {
          name: locationName || `Station (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
          region: om.timezone || 'Urban Watershed',
          country: '',
          lat,
          lon,
          localtime: (curr.time || new Date().toISOString()).replace('T', ' '),
        },
        current: {
          temperature: curr.temperature_2m !== undefined ? Math.round(curr.temperature_2m * 10) / 10 : 24.0,
          humidity: Math.round(Number(curr.relative_humidity_2m ?? 75)),
          rainfall: Math.round(rainMm * 10) / 10,
          windSpeed: Math.round(Number(curr.wind_speed_10m ?? 12) * 10) / 10,
          condition: wmo.text,
          icon: wmo.icon,
          isDay: curr.is_day ?? 1,
          lastUpdated: (curr.time || new Date().toISOString()).replace('T', ' '),
        },
        forecast,
        status: 'LIVE DATA',
        is_mock: false,
      };

      return {
        ...payload,
        estimated_flood_risk: riskEngine.calculateFromWeatherDict(payload),
      };
    }
  } catch {
    // Graceful fallback to simulated sample data
  }

  const fallback = generateMockWeatherPayload(lat, lon, locationName);
  return {
    ...fallback,
    estimated_flood_risk: riskEngine.calculateFromWeatherDict(fallback),
  };
}

export async function syncWeatherForLocation(loc: LocationRecord) {
  const weatherPayload = await getWeatherForCoordinates(loc.latitude, loc.longitude, loc.name);
  const curr = weatherPayload.current;
  const reading = store.recordWeatherReading({
    location_id: loc.id,
    temperature_c: curr.temperature,
    humidity_pct: curr.humidity,
    precipitation_mm: curr.rainfall,
    rain_rate_mm_h: curr.rainfall,
    wind_speed_kmh: curr.windSpeed,
    weather_condition: curr.condition,
    is_simulated: Boolean(weatherPayload.is_mock),
    data_source: weatherPayload.is_mock ? 'DEMO / SIMULATED DATASET' : 'Live Weather API',
  });
  return { reading, weatherPayload };
}

export async function syncAllLocationsWeather() {
  const details: Array<Record<string, unknown>> = [];
  let syncedCount = 0;
  let failedCount = 0;

  for (const loc of store.locations) {
    try {
      const { reading } = await syncWeatherForLocation(loc);
      if (reading) {
        syncedCount++;
        details.push({
          location_id: loc.id,
          location_name: loc.name,
          status: 'synced',
          temperature_c: reading.temperature_c,
          rain_rate_mm_h: reading.rain_rate_mm_h,
          condition: reading.weather_condition,
        });
      } else {
        failedCount++;
      }
    } catch (err: any) {
      failedCount++;
      details.push({
        location_id: loc.id,
        location_name: loc.name,
        status: 'failed',
        error: err?.message || 'Weather sync failed',
      });
    }
  }

  return {
    success: syncedCount > 0,
    summary: {
      synced_count: syncedCount,
      failed_count: failedCount,
      total_locations: store.locations.length,
      provider: process.env.WEATHER_API_KEY ? 'WeatherAPI' : 'Open-Meteo',
      details,
    },
  };
}
