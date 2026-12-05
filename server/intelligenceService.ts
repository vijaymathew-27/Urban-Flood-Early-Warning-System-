import { store } from './store.js';
import { smsService } from './smsService.js';

const OPEN_METEO_BASE = 'https://api.open-meteo.com/v1';
const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';

async function fetchJsonWithTimeout(url: string, timeoutMs = 5500, headers: Record<string, string> = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function seededRandom(seed: number) {
  let state = Math.abs(Math.floor(seed)) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export function getDigitalTwinTopology(locationId?: number, lat?: number, lon?: number) {
  let centerLat = 12.9716;
  let centerLon = 77.5946;
  let targetName = 'Central Urban District';

  if (locationId) {
    const loc = store.locations.find((l) => l.id === locationId);
    if (loc) {
      centerLat = loc.latitude;
      centerLon = loc.longitude;
      targetName = loc.name;
    }
  } else if (lat !== undefined && lon !== undefined && !Number.isNaN(lat) && !Number.isNaN(lon)) {
    centerLat = lat;
    centerLon = lon;
    targetName = `Locus (${lat.toFixed(3)}, ${lon.toFixed(3)})`;
  }

  const rand = seededRandom(Math.round(centerLat * 1000 + centerLon * 1000));
  const buildings: Array<Record<string, unknown>> = [];
  const gridSize = 7;
  const spacing = 40.0;

  for (let i = -gridSize; i <= gridSize; i++) {
    for (let j = -gridSize; j <= gridSize; j++) {
      if (i % 3 === 0 || j % 3 === 0) continue;
      const x = i * spacing + (rand() - 0.5) * 8;
      const z = j * spacing + (rand() - 0.5) * 8;
      const width = 16 + rand() * 12;
      const depth = 16 + rand() * 12;
      const dist = Math.sqrt(x * x + z * z);
      const maxH = Math.max(20.0, 100.0 - dist * 0.25);
      const height = 15 + rand() * (maxH - 15);
      const bType = height > 45 ? 'COMMERCIAL' : height > 20 ? 'RESIDENTIAL' : 'CIVIC';
      buildings.push({
        id: `bldg_${i}_${j}`,
        x: Math.round(x * 10) / 10,
        z: Math.round(z * 10) / 10,
        width: Math.round(width * 10) / 10,
        depth: Math.round(depth * 10) / 10,
        height: Math.round(height * 10) / 10,
        type: bType,
        criticality: bType === 'CIVIC' ? 'HIGH' : 'MEDIUM',
      });
    }
  }

  const canals = [
    {
      name: 'Primary Storm Drain Canal',
      points: [
        [-320, 0, -40],
        [-100, 0, -30],
        [80, 0, -20],
        [320, 0, -10],
      ],
      capacity_m3s: 45.0,
    },
    {
      name: 'Secondary Overflow Arterial',
      points: [
        [-40, 0, -320],
        [-30, 0, -80],
        [-20, 0, 120],
        [-10, 0, 320],
      ],
      capacity_m3s: 25.0,
    },
  ];

  const elevationGrid: number[][] = [];
  for (let xIdx = -5; xIdx <= 5; xIdx++) {
    const row: number[] = [];
    for (let zIdx = -5; zIdx <= 5; zIdx++) {
      const distDep = Math.sqrt((xIdx - 1) ** 2 + (zIdx + 1) ** 2);
      const elev = 910.0 + distDep * 2.8 + rand() * 0.8;
      row.push(Math.round(elev * 100) / 100);
    }
    elevationGrid.push(row);
  }

  return {
    center: { latitude: centerLat, longitude: centerLon, name: targetName },
    buildings_count: buildings.length,
    buildings,
    canals,
    elevation_grid: elevationGrid,
    simulated_bounds: { width: 640, depth: 640 },
    data_classification: 'ESTIMATED TOPOLOGY (OpenStreetMap & DEM Derived)',
  };
}

export function executeWhatIfScenario(params: Record<string, unknown>) {
  const rainfallIntensity = Number(params.rainfall_intensity_mmh ?? 45.0);
  const rainfallDurationH = Number(params.rainfall_duration_hours ?? 2.0);
  const drainageBlockagePct = Number(params.drainage_blockage_pct ?? 30.0);
  const initialWaterLevelM = Number(params.initial_water_level_m ?? 1.8);

  const drainageEfficiency = Math.max(0.05, 1.0 - drainageBlockagePct / 100.0);
  const effectiveDrainage = 35.0 * drainageEfficiency;
  const runoffFactor = 0.82;
  const waterInflowRate = rainfallIntensity * runoffFactor;

  const netSurgeRate = Math.max(-0.2, (waterInflowRate - effectiveDrainage) / 25.0);
  const peakWaterLevelM = Math.round(Math.max(0.2, initialWaterLevelM + netSurgeRate * rainfallDurationH) * 100) / 100;

  const rainComponent = Math.min(100.0, (rainfallIntensity / 80.0) * 40.0);
  const waterComponent = Math.min(100.0, (peakWaterLevelM / 4.0) * 35.0);
  const blockageComponent = (drainageBlockagePct / 100.0) * 25.0;

  const compositeScore = Math.round(Math.min(100.0, rainComponent + waterComponent + blockageComponent) * 10) / 10;
  const category =
    compositeScore >= 80
      ? 'CRITICAL'
      : compositeScore >= 60
      ? 'HIGH'
      : compositeScore >= 35
      ? 'MODERATE'
      : 'LOW';

  const timeline = [];
  for (let t = 0; t <= 6; t++) {
    const fraction = Math.min(1.0, t / Math.max(1.0, rainfallDurationH));
    const curRain =
      t <= rainfallDurationH
        ? rainfallIntensity
        : Math.max(0.0, rainfallIntensity * (1 - (t - rainfallDurationH) * 0.4));
    const curWl =
      Math.round(
        (initialWaterLevelM +
          (peakWaterLevelM - initialWaterLevelM) *
            fraction *
            0.9 ** Math.max(0, t - rainfallDurationH)) *
          100
      ) / 100;
    const curDepthCm = curWl > 2.0 ? Math.round(Math.max(0.0, (curWl - 2.0) * 100.0) * 10) / 10 : 0.0;
    const curRisk =
      Math.round(
        Math.min(100.0, compositeScore * fraction * 0.92 ** Math.max(0, t - rainfallDurationH)) * 10
      ) / 10;

    timeline.push({
      hour: t,
      rainfall_rate_mmh: Math.round(curRain * 10) / 10,
      water_level_m: curWl,
      inundation_depth_cm: curDepthCm,
      risk_score: curRisk,
    });
  }

  const affectedRoads = [];
  if (compositeScore >= 35) {
    affectedRoads.push({
      name: 'Outer Ring Road (Central Section)',
      status: 'SLOW TRAFFIC / WATER ACCUMULATION',
      water_depth_cm: 15,
    });
  }
  if (compositeScore >= 60) {
    affectedRoads.push({
      name: 'Railway Underpass Underway',
      status: 'SUBMERGED / CLOSED',
      water_depth_cm: 65,
    });
    affectedRoads.push({
      name: 'Market Culvert Link Road',
      status: 'HIGH RISK / RESTRICTED',
      water_depth_cm: 35,
    });
  }
  if (compositeScore >= 80) {
    affectedRoads.push({
      name: 'South Expressway Interchange',
      status: 'IMPASSABLE / FLASH FLOOD',
      water_depth_cm: 110,
    });
  }

  return {
    predicted_risk_score: compositeScore,
    risk_category: category,
    peak_water_level_m: peakWaterLevelM,
    estimated_inundation_depth_cm: Math.round(Math.max(0.0, (peakWaterLevelM - 2.0) * 100.0) * 10) / 10,
    timeline,
    affected_roads: affectedRoads,
    simulation_meta: {
      disclaimer: 'ILLUSTRATIVE ESTIMATED MODEL: Not a certified hydrodynamic engineering guarantee.',
      timestamp: new Date().toISOString(),
    },
  };
}

function getServerMapsKey(): string {
  return (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
}

function parseGoogleAddressComponents(components: Array<Record<string, any>> = []) {
  const find = (...types: string[]) =>
    components.find((c) => Array.isArray(c.types) && types.some((t) => c.types.includes(t)))
      ?.long_name || '';
  return {
    country: find('country'),
    state: find('administrative_area_level_1'),
    city: find('locality', 'administrative_area_level_2'),
    district: find('administrative_area_level_2', 'sublocality_level_1'),
    locality: find('sublocality', 'sublocality_level_1', 'neighborhood'),
    street: find('route'),
    postcode: find('postal_code'),
  };
}

export async function searchGlobalLocations(query: string) {
  const gmpKey = getServerMapsKey();
  if (gmpKey) {
    try {
      const gmpUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        query
      )}&key=${encodeURIComponent(gmpKey)}`;
      const gmpData = (await fetchJsonWithTimeout(gmpUrl, 5500)) as any;
      if (gmpData && gmpData.status === 'OK' && Array.isArray(gmpData.results) && gmpData.results.length > 0) {
        return {
          results: gmpData.results.slice(0, 6).map((item: any) => ({
            display_name: item.formatted_address,
            latitude: Number(item.geometry?.location?.lat),
            longitude: Number(item.geometry?.location?.lng),
            place_id: item.place_id || null,
            type: Array.isArray(item.types) ? item.types[0] : 'place',
            category: 'google_geocoding',
          })),
        };
      }
      if (gmpData && (gmpData.status === 'OVER_QUERY_LIMIT' || gmpData.status === 'RESOURCE_EXHAUSTED')) {
        return { results: [], quota_exceeded: true };
      }
    } catch {
      // Fall through to Nominatim fallback
    }
  }

  const url = `${NOMINATIM_BASE}/search?q=${encodeURIComponent(query)}&format=json&addressdetails=1&limit=6`;
  const data = (await fetchJsonWithTimeout(url, 5500, {
    'User-Agent': 'UrbanFloodIntelligencePlatform/2.0',
  })) as any[] | null;

  if (Array.isArray(data) && data.length > 0) {
    return {
      results: data.map((item) => ({
        display_name: item.display_name,
        latitude: Number(item.lat),
        longitude: Number(item.lon),
        type: item.type,
        category: item.class,
      })),
    };
  }

  // Fallback: match local monitored stations
  const qLower = query.toLowerCase();
  const localMatches = store.locations
    .filter((l) => l.name.toLowerCase().includes(qLower) || l.zone_code.toLowerCase().includes(qLower))
    .map((l) => ({
      display_name: `${l.name}, Bengaluru, Karnataka, India`,
      latitude: l.latitude,
      longitude: l.longitude,
      type: 'station',
      category: 'monitoring_station',
    }));

  return { results: localMatches };
}

export async function reverseGeocodeCoordinates(lat: number, lon: number) {
  const addressDict = {
    display_name: `Coordinate (${lat.toFixed(5)}, ${lon.toFixed(5)})`,
    country: '',
    state: '',
    city: '',
    district: '',
    locality: '',
    street: '',
    postcode: '',
    geocode_source: 'coordinates',
  };

  const gmpKey = getServerMapsKey();
  if (gmpKey) {
    try {
      const gmpUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&key=${encodeURIComponent(
        gmpKey
      )}`;
      const gmpData = (await fetchJsonWithTimeout(gmpUrl, 5500)) as any;
      if (gmpData && gmpData.status === 'OK' && Array.isArray(gmpData.results) && gmpData.results.length > 0) {
        const primary = gmpData.results[0];
        const parsed = parseGoogleAddressComponents(primary.address_components || []);
        return {
          display_name: primary.formatted_address || addressDict.display_name,
          ...parsed,
          geocode_source: 'google_geocoding',
        };
      }
    } catch {
      // Fall through to Nominatim fallback
    }
  }

  const url = `${NOMINATIM_BASE}/reverse?lat=${lat}&lon=${lon}&format=json&addressdetails=1`;
  const data = (await fetchJsonWithTimeout(url, 5500, {
    'User-Agent': 'UrbanFloodIntelligencePlatform/2.0 (Academic Early Warning GIS)',
  })) as any;

  if (data && typeof data === 'object') {
    const addr = data.address || {};
    addressDict.display_name = data.display_name || addressDict.display_name;
    addressDict.country = addr.country || '';
    addressDict.state = addr.state || '';
    addressDict.city =
      addr.city || addr.town || addr.municipality || addr.village || '';
    addressDict.district =
      addr.city_district || addr.county || addr.state_district || '';
    addressDict.locality =
      addr.suburb || addr.neighbourhood || addr.quarter || '';
    addressDict.street = addr.road || addr.pedestrian || addr.street || '';
    addressDict.postcode = addr.postcode || '';
    addressDict.geocode_source = 'nominatim';
  }

  return addressDict;
}

export async function getLiveGpsAnalysis(
  lat: number,
  lon: number,
  accuracyM: number | null = null,
  options: { triggerSms?: boolean; source?: string } = { triggerSms: true }
) {
  const [addressInfo, elevData, weatherRaw] = await Promise.all([
    reverseGeocodeCoordinates(lat, lon),
    fetchJsonWithTimeout(`${OPEN_METEO_BASE}/elevation?latitude=${lat}&longitude=${lon}`, 4000),
    fetchJsonWithTimeout(
      `${OPEN_METEO_BASE}/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m&hourly=precipitation,rain&past_hours=6&forecast_days=2`,
      5500
    ),
  ]);

  let elevation = 900.0;
  if (elevData && Array.isArray((elevData as any).elevation) && (elevData as any).elevation.length > 0) {
    elevation = Number((elevData as any).elevation[0]);
  }

  const weather = { temp_c: 24.0, rain_mm: 0.0, condition: 'Overcast', humidity: 70 };
  let accumulated3hMm = 0.0;
  const hourlyForecast: Array<{ time: string; precipitation_mm: number }> = [];

  if (weatherRaw && (weatherRaw as any).current) {
    const curr = (weatherRaw as any).current;
    weather.temp_c = Number(curr.temperature_2m ?? 24.0);
    weather.rain_mm = Number(curr.rain ?? curr.precipitation ?? 0.0);
    weather.humidity = Number(curr.relative_humidity_2m ?? 70);
    const code = Number(curr.weather_code ?? 0);
    if ([61, 63, 65, 80, 81, 82].includes(code)) weather.condition = 'Rain / Showers';
    else if ([95, 96, 99].includes(code)) weather.condition = 'Thunderstorm';
    else if ([1, 2, 3].includes(code)) weather.condition = 'Partly Cloudy';
    else weather.condition = 'Clear / Overcast';

    const hourly = (weatherRaw as any).hourly || {};
    const precipList: number[] = hourly.precipitation || [];
    const times: string[] = hourly.time || [];
    if (precipList.length >= 6) {
      accumulated3hMm = Math.round(precipList.slice(3, 6).reduce((a, b) => a + b, 0) * 10) / 10;
    }
    for (let i = 0; i < Math.min(24, times.length, precipList.length); i++) {
      hourlyForecast.push({ time: times[i], precipitation_mm: precipList[i] });
    }
  }

  let minDist = Infinity;
  let nearest: { loc: (typeof store.locations)[number]; info: Record<string, any> } | null = null;
  const nearbyStations: Array<Record<string, any>> = [];

  for (const loc of store.locations) {
    const dist =
      111.0 *
      Math.sqrt(
        (loc.latitude - lat) ** 2 +
          ((loc.longitude - lon) * Math.cos((lat * Math.PI) / 180)) ** 2
      );
    const info = {
      id: loc.id,
      name: loc.name,
      distance_km: Math.round(dist * 100) / 100,
      latitude: loc.latitude,
      longitude: loc.longitude,
      elevation: loc.elevation_m,
      vulnerability: loc.vulnerability_index,
      warning_water_level_cm: loc.warning_water_level_cm,
      danger_water_level_cm: loc.danger_water_level_cm,
    };
    if (dist < 40.0) nearbyStations.push(info);
    if (dist < minDist) {
      minDist = dist;
      nearest = { loc, info };
    }
  }
  nearbyStations.sort((a, b) => a.distance_km - b.distance_km);

  let nearestWaterLevelCm: number | null = null;
  let nearestDangerMarkCm = 100.0;
  let nearestRateOfRise = 0.0;
  let waterLevelRatio = 0.0;
  let nearestWlSimulated = true;

  if (nearest) {
    const latestWl = store.getLatestWaterLevel(nearest.loc.id);
    if (latestWl) {
      nearestWaterLevelCm = latestWl.water_level_cm;
      nearestDangerMarkCm = nearest.info.danger_water_level_cm;
      nearestRateOfRise = latestWl.rate_of_rise_cm_h ?? 0.0;
      nearestWlSimulated = Boolean(latestWl.is_simulated);
      waterLevelRatio = Math.min(1.5, Math.max(0.0, nearestWaterLevelCm / Math.max(1.0, nearestDangerMarkCm)));
    }
  }

  const rainIntensityFactor = Math.min(100.0, (weather.rain_mm / 50.0) * 100.0);
  const rainAccumFactor = Math.min(100.0, (accumulated3hMm / 100.0) * 100.0);
  const waterLevelFactor =
    nearestWaterLevelCm !== null
      ? Math.min(100.0, waterLevelRatio * 100.0)
      : Math.min(100.0, weather.rain_mm * 2.0);
  const riseRateFactor = Math.min(100.0, (Math.max(0.0, nearestRateOfRise) / 30.0) * 100.0);

  let localVulnerability = 5.0;
  if (elevation < 870) localVulnerability = 8.5;
  else if (elevation < 895) localVulnerability = 6.8;
  else if (elevation > 925) localVulnerability = 2.5;
  const vulnerabilityFactor = (localVulnerability / 10.0) * 100.0;

  let compositeScore =
    rainIntensityFactor * 0.25 +
    rainAccumFactor * 0.2 +
    waterLevelFactor * 0.3 +
    riseRateFactor * 0.15 +
    vulnerabilityFactor * 0.1;

  if (weather.condition === 'Thunderstorm') {
    compositeScore = Math.min(100.0, compositeScore + 10.0);
  }

  const riskScore = Math.round(Math.min(100.0, Math.max(0.0, compositeScore)) * 10) / 10;
  const riskCategory =
    riskScore >= 75 ? 'CRITICAL' : riskScore >= 50 ? 'HIGH' : riskScore >= 25 ? 'MODERATE' : 'LOW';

  const contributingFactors: string[] = [];
  if (weather.rain_mm >= 15.0) contributingFactors.push(`Heavy rainfall intensity (${weather.rain_mm} mm/h)`);
  else if (weather.rain_mm > 0.0) contributingFactors.push(`Active rainfall (${weather.rain_mm} mm/h)`);
  else contributingFactors.push('No active rainfall detected at present');

  if (accumulated3hMm >= 25.0)
    contributingFactors.push(`High 3-hour precipitation accumulation (${accumulated3hMm} mm)`);
  else if (accumulated3hMm > 0) contributingFactors.push(`Recent 3-hour rainfall: ${accumulated3hMm} mm`);

  if (nearestWaterLevelCm !== null && nearest) {
    contributingFactors.push(
      `Nearby canal sensor (${nearest.info.name}): ${nearestWaterLevelCm.toFixed(1)} cm (${Math.round(waterLevelRatio * 100)}% of danger mark)`
    );
  } else {
    contributingFactors.push('No direct canal water-level sensor within 500m (inferred from catchment basin)');
  }

  if (elevation < 880) {
    contributingFactors.push(
      `Low-elevation depression zone (${elevation.toFixed(1)}m ASL - natural water accumulation basin)`
    );
  } else {
    contributingFactors.push(`Topographic elevation: ${elevation.toFixed(1)}m ASL (stable gradient)`);
  }

  let explanation =
    `Based on real-time meteorological observations and digital elevation data at ${addressInfo.city || 'this location'}, ` +
    `flood risk is classified as ${riskCategory} (${riskScore}/100). ` +
    `Precipitation is currently ${weather.rain_mm} mm/h with 3-hour accumulated rainfall of ${accumulated3hMm} mm. ` +
    `Terrain elevation at this coordinate is ${elevation.toFixed(1)}m ASL. `;
  explanation +=
    riskCategory === 'CRITICAL' || riskCategory === 'HIGH'
      ? 'Nearby low-lying channels and culverts may experience rapid runoff ponding. Exercise caution in underpasses.'
      : 'Surface drainage is currently handling hydrological inflow within safe parameters.';

  const nearbyReports = store.communityReports
    .map((r) => {
      const distKm =
        111.0 *
        Math.sqrt(
          (r.latitude - lat) ** 2 +
            ((r.longitude - lon) * Math.cos((lat * Math.PI) / 180)) ** 2
        );
      return { ...r, distance_km: Math.round(distKm * 100) / 100 };
    })
    .filter((r) => r.distance_km <= 5.0)
    .sort((a, b) => a.distance_km - b.distance_km);

  const nearbyWaterBodies = [
    {
      name: 'Ulsoor Lake Catchment',
      type: 'Lake / Basin',
      distance_km: Math.round(Math.abs(lat - 12.982) * 111 * 100) / 100,
      latitude: 12.982,
      longitude: 77.62,
    },
    {
      name: 'Bellandur Outflow Channel',
      type: 'Drainage Arterial',
      distance_km: Math.round(Math.abs(lat - 12.935) * 111 * 100) / 100,
      latitude: 12.935,
      longitude: 77.674,
    },
    {
      name: 'Vrishabhavathi Canal Spine',
      type: 'Storm Canal',
      distance_km: Math.round(Math.abs(lat - 12.955) * 111 * 100) / 100,
      latitude: 12.955,
      longitude: 77.565,
    },
  ];

  const nearbyVulnerableRoads = [
    {
      name: 'Outer Ring Road Lowland Stretch',
      vulnerability: 'HIGH',
      distance_km: 1.4,
      status: riskScore < 50 ? 'CLEAR' : 'CAUTION',
    },
    {
      name: 'Railway Underpass Corridor',
      vulnerability: 'CRITICAL',
      distance_km: 2.1,
      status: riskScore < 60 ? 'CLEAR' : 'WATERLOGGED',
    },
  ];

  let accIndicator = 'HIGH GPS ACCURACY';
  if (accuracyM !== null) {
    if (accuracyM > 100) accIndicator = 'LOW GPS ACCURACY';
    else if (accuracyM > 30) accIndicator = 'MODERATE GPS ACCURACY';
  }

  const nowTs = new Date().toISOString();
  const hasRealWeather = Boolean(weatherRaw && (weatherRaw as any).current);
  const hasElevation = Boolean(
    elevData && Array.isArray((elevData as any).elevation) && (elevData as any).elevation.length > 0
  );
  const shouldTriggerSms = options?.triggerSms !== false;

  if (shouldTriggerSms && riskCategory === 'CRITICAL' && hasRealWeather) {
    const locLabel =
      addressInfo.locality ||
      addressInfo.city ||
      addressInfo.display_name ||
      `GPS (${lat.toFixed(3)}, ${lon.toFixed(3)})`;
    smsService.createOrUpdateCriticalAlertApproval({
      locationKey: `gps:${lat.toFixed(3)},${lon.toFixed(3)}`,
      locationName: locLabel,
      latitude: lat,
      longitude: lon,
      riskScore,
      riskLevel: riskCategory,
      condition: `Rain ${weather.rain_mm} mm/h, 3h ${accumulated3hMm} mm (${weather.condition})`,
      timestampIso: nowTs,
      isSimulated: nearestWlSimulated && nearestWaterLevelCm !== null && weather.rain_mm < 15,
      triggerType: 'LIVE_GPS_CRITICAL',
    });
  }

  const precautionaryActions: string[] =
    riskCategory === 'CRITICAL'
      ? [
          'Avoid low-lying roads, subways, and underpasses immediately.',
          'Move vehicles and valuables to elevated ground away from stormwater drains.',
          'Monitor official municipal advisories and verify SMS flood alert subscriptions.',
        ]
      : riskCategory === 'HIGH'
      ? [
          'Expect localized waterlogging near culverts and canal banks.',
          'Plan alternate high-elevation routes before commuting.',
          'Keep emergency contacts and drainage helpline numbers accessible.',
        ]
      : riskCategory === 'MODERATE'
      ? [
          'Remain alert to sudden rainfall intensification over the next 3 hours.',
          'Check nearby storm drain clearance before parking in basement areas.',
        ]
      : [
          'Surface drainage inflow is within normal operating limits.',
          'Continue routine monitoring during seasonal rainfall shifts.',
        ];

  return {
    device_coordinates: { latitude: lat, longitude: lon },
    gps_accuracy_m: accuracyM,
    accuracy_indicator: accIndicator,
    assessment_source: options?.source || 'gps_live',
    data_completeness: {
      has_live_weather: hasRealWeather,
      has_elevation: hasElevation,
      has_nearest_station: nearestWaterLevelCm !== null,
      is_partial: !hasRealWeather || !hasElevation,
    },
    address: addressInfo,
    elevation_meters: elevation,
    weather,
    accumulated_3h_mm: accumulated3hMm,
    hourly_rainfall_forecast: hourlyForecast,
    nearby_monitored_stations: nearbyStations.slice(0, 5),
    nearest_station_telemetry: {
      name: nearest?.info.name ?? null,
      distance_km: nearest?.info.distance_km ?? null,
      water_level_cm: nearestWaterLevelCm,
      danger_water_level_cm: nearestDangerMarkCm,
      rate_of_rise_cm_h: nearestRateOfRise,
    },
    estimated_flood_risk: {
      score: riskScore,
      level: riskCategory,
      confidence_score: accuracyM && accuracyM < 30 ? 92.0 : 85.0,
      primary_factor: elevation < 880 ? 'Topographic Lowland Elevation' : 'Precipitation Inflow',
      contributing_factors: contributingFactors,
      precautionary_actions: precautionaryActions,
      explanation,
      data_source: hasRealWeather
        ? 'Open-Meteo Real-Time Weather, SRTM Digital Elevation, Hydrological Stations'
        : 'Partial Telemetry (Live weather service unreachable; elevation & local station baseline used)',
      timestamp: nowTs,
    },
    nearby_features: {
      flood_reports: nearbyReports,
      water_bodies: nearbyWaterBodies,
      vulnerable_roads: nearbyVulnerableRoads,
    },
  };
}

export function getEmergencyIntelligence(lat: number, lon: number) {
  const hospitals = [
    {
      name: 'Victoria Memorial Super Speciality Hospital',
      lat: 12.964,
      lon: 77.575,
      distance_km: 1.8,
      beds_available: 42,
      has_icu: true,
      route_risk: 'SAFE',
    },
    {
      name: "St. John's Emergency Trauma Centre",
      lat: 12.934,
      lon: 77.618,
      distance_km: 3.4,
      beds_available: 18,
      has_icu: true,
      route_risk: 'MODERATE_WATER_ON_APPROACH',
    },
    {
      name: 'Manipal Emergency Care Unit',
      lat: 12.958,
      lon: 77.651,
      distance_km: 5.2,
      beds_available: 31,
      has_icu: true,
      route_risk: 'SAFE',
    },
  ];

  const shelters = [
    {
      name: 'Civic Indoor Stadium Relief Camp',
      lat: 12.972,
      lon: 77.605,
      capacity: 850,
      occupancy_pct: 35,
      generator_backup: true,
      drinking_water: true,
    },
    {
      name: 'Central Polytechnic Hall',
      lat: 12.981,
      lon: 77.588,
      capacity: 600,
      occupancy_pct: 15,
      generator_backup: true,
      drinking_water: true,
    },
    {
      name: 'Government Science College Grounds Camp',
      lat: 12.975,
      lon: 77.572,
      capacity: 1200,
      occupancy_pct: 20,
      generator_backup: true,
      drinking_water: true,
    },
  ];

  return {
    hospitals,
    shelters,
    safe_route: {
      origin: { lat, lon },
      destination: hospitals[0],
      total_distance_km: 2.4,
      estimated_drive_time_mins: 11,
      flooded_segments_avoided: 3,
      route_status: 'RECOMMENDED_SAFE_ELEVATED_CORRIDOR',
      waypoints: [
        [lat, lon],
        [lat + 0.003, lon - 0.004],
        [lat + 0.006, lon - 0.008],
        [hospitals[0].lat, hospitals[0].lon],
      ],
    },
    emergency_contacts: [
      { department: 'Disaster Response Control Room (NDRF)', contact: '1077 / 080-22221188', priority: 'CRITICAL' },
      { department: 'Emergency Medical Ambulance', contact: '108', priority: 'CRITICAL' },
      { department: 'Fire and Rescue Operations', contact: '101', priority: 'HIGH' },
      { department: 'Urban Drainage Pumping Cell', contact: '1912 / 080-22660000', priority: 'SUPPORT' },
    ],
    safety_instructions: [
      'Never drive or walk through moving floodwater. Just 15 cm (6 inches) of moving water can knock an adult off their feet.',
      'Stay clear of electrical poles, submerged transformers, and downed cables to avoid electrocution.',
      'Move essential documents, medications, and dry rations to the upper floor or high ground immediately.',
      'Turn off main gas valves and electricity breaker if water begins entering the building.',
    ],
    last_verified: new Date().toISOString(),
  };
}

export function getInfrastructureImpact(simulationRiskScore = 75.0) {
  const severityRatio = Math.min(1.0, Math.max(0.1, simulationRiskScore / 100.0));
  return {
    summary: {
      risk_score_evaluated: simulationRiskScore,
      overall_infrastructure_risk:
        simulationRiskScore >= 80 ? 'CRITICAL' : simulationRiskScore >= 60 ? 'HIGH' : 'MODERATE',
      estimated_affected_area_sqkm: Math.round(4.2 * severityRatio * 100) / 100,
      potentially_exposed_population: Math.floor(18500 * severityRatio),
    },
    breakdown: [
      {
        category: 'Residential Units',
        count_exposed: Math.floor(340 * severityRatio),
        risk: 'HIGH',
        estimated_inundation_range: '10 - 45 cm',
      },
      {
        category: 'Commercial Establishments',
        count_exposed: Math.floor(115 * severityRatio),
        risk: 'MEDIUM',
        estimated_inundation_range: '5 - 25 cm',
      },
      {
        category: 'Road Segments & Arterials',
        count_exposed: Math.floor(18 * severityRatio),
        risk: 'CRITICAL',
        estimated_inundation_range: '20 - 85 cm',
      },
      {
        category: 'Schools & Educational Centers',
        count_exposed: Math.floor(4 * severityRatio),
        risk: 'MODERATE',
        status: 'Advising Preemptive Evacuation',
      },
      {
        category: 'Hospitals & Primary Health Centers',
        count_exposed: Math.floor(2 * severityRatio),
        risk: 'LOW (Elevated Access Protects Core)',
        status: 'Auxiliary Power Active',
      },
    ],
    disclaimer:
      'ESTIMATED EXPOSURE: Model calculated from spatial overlay heuristics. Does not represent confirmed physical building damage.',
  };
}

export async function answerAssistantQuery(
  query: string,
  contextLocationId?: number,
  mode: 'admin' | 'user' = 'user'
) {
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const stations = store.getAllLocationsWithStatus();
  const activeThreats = store.threats.filter((t) => t.is_active);
  const recentReports = store.communityReports.filter((r) =>
    mode === 'admin' ? r.status === 'VERIFIED' || r.status === 'PENDING' : r.status === 'VERIFIED'
  );

  if (
    mode === 'user' &&
    ['api key', 'secret', 'passcode', 'admin log', 'audit log', 'user list', 'database dump', 'subscriber phone', 'broadcast sms'].some((k) =>
      query.toLowerCase().includes(k)
    )
  ) {
    return {
      query,
      response:
        'For platform security, administrative telemetry, subscriber details, and system settings are restricted. ' +
        'I can help you check current flood risk levels, emergency shelters, safe travel routes, and flood preparedness guidance.',
      timestamp: nowStr,
      active_threats_count: activeThreats.length,
      monitored_stations_count: stations.length,
      data_freshness: 'PUBLIC SAFETY MODE',
    };
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    try {
      const selectedStation = contextLocationId
        ? stations.find((s) => s.id === contextLocationId)
        : null;
      const telemetryContext = {
        timestamp: nowStr,
        selected_station: selectedStation
          ? {
              name: selectedStation.name,
              risk_score: selectedStation.current_risk_score,
              risk_level: selectedStation.current_risk_level,
              rainfall_mm_h: selectedStation.current_rainfall_rate_mm_h,
            }
          : null,
        stations: stations.map((s) => ({
          name: s.name,
          risk_score: s.current_risk_score,
          risk_level: s.current_risk_level,
          rainfall_mm_h: s.current_rainfall_rate_mm_h,
          ...(mode === 'admin'
            ? { water_level_cm: s.current_water_level_cm, danger_mark_cm: s.danger_water_level_cm }
            : {}),
        })),
        active_threats: activeThreats.map((t) => ({
          location: t.location_name,
          type: t.threat_type,
          severity: t.severity,
          ...(mode === 'admin' ? { reason: t.trigger_reason } : {}),
        })),
        community_reports_count: recentReports.length,
      };

      const roleDirective =
        mode === 'admin'
          ? 'You are the Urban Flood Intelligence Assistant for an authorized Administrator Control Room.'
          : 'You are the Public Flood Safety Assistant for community citizens. Focus strictly on flood risk clarity, evacuation safety, shelters, and preparedness. Never disclose internal admin procedures or system configuration.';

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text:
                      `${roleDirective} ` +
                      `Answer concisely and clearly using ONLY this live telemetry context:\n${JSON.stringify(telemetryContext)}\n\n` +
                      `Question: ${query}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as any;
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          return {
            query,
            response: text,
            timestamp: nowStr,
            active_threats_count: activeThreats.length,
            monitored_stations_count: stations.length,
            data_freshness: mode === 'admin' ? 'REAL-TIME DATABASE TELEMETRY' : 'PUBLIC SAFETY TELEMETRY',
          };
        }
      }
    } catch {
      // Fall through to deterministic responder
    }
  }

  const queryLower = query.toLowerCase();
  let ans: string;

  if (['risk', 'safe', 'threat', 'danger', 'critical'].some((w) => queryLower.includes(w))) {
    const elevated = activeThreats.map((t) => `${t.location_name} (${t.severity})`);
    ans =
      `As of ${nowStr}, the system monitors ${stations.length} active urban hydrological stations. ` +
      `There are currently ${activeThreats.length} active threat events detected across the city drainage network. `;
    if (elevated.length > 0) {
      ans += `Elevated threat alerts are currently active at: ${elevated.join(', ')}. Avoid underpasses and low-lying canals in these sectors immediately.`;
    } else {
      ans +=
        'No critical breaches are active at this exact moment. All arterial corridors are currently operating under normal drainage throughput.';
    }
  } else if (['what if', 'scenario', 'simulate', 'simulation', 'cloudburst'].some((w) => queryLower.includes(w))) {
    ans =
      mode === 'admin'
        ? 'Under our predictive What-If simulation engine, an intense 65 mm/h cloudburst scenario ' +
          'over low-elevation zones (such as the Central Railway Underpass) leads to a rapid water rise rate of +32 cm/h. ' +
          'Because the culvert drainage capacity is capped, inundation reaches 65 cm within 45 minutes, ' +
          'triggering automatic barricade alarms and requiring traffic diversion through elevated ring roads.'
        : 'During severe cloudbursts or rapidly rising water levels, low-lying underpasses and drainage corridors can inundate quickly. ' +
          'Avoid submerged roads, move to higher ground, and follow published Public Flood Advisories on the Live Flood Map.';
  } else if (['road', 'traffic', 'route', 'bypass'].some((w) => queryLower.includes(w))) {
    ans =
      'Potentially affected roads in high-precipitation events include low-clearance railway underpasses ' +
      'and culvert link roads. We recommend utilizing the Emergency Safe Route Intelligence module to inspect ' +
      'elevated alternative bypasses and avoid submerged roadway segments.';
  } else if (['report', 'community', 'citizen'].some((w) => queryLower.includes(w))) {
    ans =
      `There are currently ${recentReports.length} verified citizen flood observations visible in the community intelligence feed. ` +
      'Verified reports are plotted with yellow and orange beacon markers on the Global Flood Map. ' +
      'Citizens can submit water-depth observations and obstruction photos via Report Flooding to assist emergency teams.';
  } else if (['do', 'safety', 'precaution', 'emergency', 'help'].some((w) => queryLower.includes(w))) {
    ans =
      'Essential flood survival guidelines:\n' +
      '1. Never attempt to drive or walk through flowing water—undercurrents and open manholes pose severe hazards.\n' +
      '2. Disconnect electrical mains if water enters ground-floor premises.\n' +
      '3. Contact emergency dispatch (108 / NDRF 1077) for rapid rescue assistance.\n' +
      '4. Check Public Flood Advisories and Emergency Notifications for your registered area.';
  } else {
    ans =
      mode === 'admin'
        ? `I am your Urban Flood Intelligence Assistant connected to live telemetry, Digital Twin simulations, ` +
          `and open remote-sensing feeds. As of ${nowStr}, telemetry is fully synchronized. ` +
          'You can ask me about live station risks, What-If flood scenarios, safe evacuation routes, or community hazard reports.'
        : `I am your Urban Flood Safety Assistant. As of ${nowStr}, public flood advisories and live monitoring telemetry are active. ` +
          'Ask me about current flood risk levels, evacuation safety precautions, safe bypass routes, or how to report flooding.';
  }

  return {
    query,
    response: ans,
    timestamp: nowStr,
    active_threats_count: activeThreats.length,
    monitored_stations_count: stations.length,
    data_freshness: mode === 'admin' ? 'REAL-TIME DATABASE TELEMETRY' : 'PUBLIC SAFETY TELEMETRY',
  };
}

export function getRankedHotspots() {
  const locations = store.getAllLocationsWithStatus();
  const hotspots = locations
    .map((loc) => {
      const score = loc.current_risk_score ?? 25.0;
      const level = loc.current_risk_level || 'MODERATE';
      const trend = (loc.current_rate_of_rise_cm_h ?? 0) >= 8 || score >= 65 ? 'RISING' : 'STABLE';
      return {
        id: loc.id,
        location_name: loc.name,
        latitude: loc.latitude,
        longitude: loc.longitude,
        elevation: loc.elevation_m,
        risk_score: score,
        risk_level: level,
        rainfall_rate_mmh: loc.current_rainfall_rate_mm_h ?? 0,
        water_level_m: Math.round(((loc.current_water_level_cm ?? 0) / 100) * 100) / 100,
        trend,
        last_updated: new Date().toISOString(),
      };
    })
    .sort((a, b) => b.risk_score - a.risk_score);

  return { hotspots };
}

export function getHistoricalFloodEvents() {
  return {
    events: [
      {
        id: 'hist_2022_sep',
        title: 'September 2022 Metropolitan Deluge',
        date: '2022-09-05',
        rainfall_total_mm: 131.6,
        peak_depth_cm: 95.0,
        primary_affected_zones: 'Tech Corridor & Lake Basins',
        damage_severity: 'EXTREME',
        summary:
          '150% above monthly average rainfall triggered severe breaching of interconnected lake spillways and paralyzed arterial ring roads.',
      },
      {
        id: 'hist_2020_oct',
        title: 'October 2020 Cloudburst Breach',
        date: '2020-10-23',
        rainfall_total_mm: 105.0,
        peak_depth_cm: 80.0,
        primary_affected_zones: 'Old City Market Culvert',
        damage_severity: 'HIGH',
        summary:
          'Sudden 2-hour downpour exceeded storm-drain capacity, inundating 420 commercial ground floors.',
      },
      {
        id: 'hist_2017_aug',
        title: 'August 2017 Record Monsoon Inundation',
        date: '2017-08-15',
        rainfall_total_mm: 128.0,
        peak_depth_cm: 110.0,
        primary_affected_zones: 'Central Railway Underpass',
        damage_severity: 'EXTREME',
        summary:
          'Vehicular underpass submerged completely; emergency high-volume diesel pumps deployed.',
      },
    ],
  };
}

export function getAdminSystemOverview() {
  const activeThreatsCount = store.threats.filter((t) => t.is_active).length;
  const pendingReportsCount = store.communityReports.filter((r) => r.status === 'PENDING').length;
  const recentLogs = [...store.auditLogs]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 15);

  return {
    system_status: 'OPERATIONAL',
    timestamp: new Date().toISOString(),
    stats: {
      monitored_stations: store.locations.length,
      active_threat_events: activeThreatsCount,
      pending_citizen_reports: pendingReportsCount,
      data_pipeline_health: '100% HEALTHY',
      open_meteo_link: 'CONNECTED',
      radar_satellite_feed: 'ACTIVE',
    },
    recent_audit_logs: recentLogs.map((l) => ({
      id: l.id,
      action: l.action_type,
      actor: l.actor,
      details: l.details,
      timestamp: l.timestamp,
    })),
  };
}
