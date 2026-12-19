// Météo locale via Open-Meteo (gratuit, sans clé d'API).
const REQUEST_TIMEOUT_MS = 10000;

// Codes météo WMO renvoyés par Open-Meteo.
const WEATHER_CODES = [
    [[0], '☀️', 'Ciel dégagé'],
    [[1], '🌤️', 'Plutôt dégagé'],
    [[2], '⛅', 'Partiellement nuageux'],
    [[3], '☁️', 'Couvert'],
    [[45, 48], '🌫️', 'Brouillard'],
    [[51, 53, 55], '🌦️', 'Bruine'],
    [[56, 57], '🌧️', 'Bruine verglaçante'],
    [[61, 63, 65], '🌧️', 'Pluie'],
    [[66, 67], '🌧️', 'Pluie verglaçante'],
    [[71, 73, 75, 77], '🌨️', 'Neige'],
    [[80, 81, 82], '🌦️', 'Averses'],
    [[85, 86], '🌨️', 'Averses de neige'],
    [[95], '⛈️', 'Orage'],
    [[96, 99], '⛈️', 'Orage avec grêle']
];

async function getJson(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Open-Meteo a répondu ${response.status}`);
    return response.json();
}

// Renvoie la ville trouvée ({ name, label, latitude, longitude }) ou null.
async function geocodeCity(query) {
    const params = new URLSearchParams({ name: query, count: '1', language: 'fr' });
    const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    const place = data.results?.[0];
    if (!place) return null;
    return {
        name: place.name,
        label: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
        latitude: place.latitude,
        longitude: place.longitude
    };
}

function formatWeather(city, daily) {
    const code = daily.weather_code?.[0];
    const [, emoji, label] = WEATHER_CODES.find(([codes]) => codes.includes(code)) || [null, '🌡️', 'Prévision'];
    const min = Math.round(daily.temperature_2m_min?.[0]);
    const max = Math.round(daily.temperature_2m_max?.[0]);
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
    const rain = daily.precipitation_probability_max?.[0];
    const rainText = Number.isFinite(rain) ? `, risque de précipitations ${rain} %` : '';
    return `**${city}** : ${emoji} ${label}, de ${min} °C à ${max} °C${rainText}`;
}

// Prévision du jour pour une ville enregistrée, ou null si elle est indisponible.
async function getDailyWeather({ city, latitude, longitude }, date, timeZone) {
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const params = new URLSearchParams({
        latitude: String(latitude),
        longitude: String(longitude),
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        timezone: timeZone,
        start_date: day,
        end_date: day
    });
    try {
        const data = await getJson(`https://api.open-meteo.com/v1/forecast?${params}`);
        return formatWeather(city, data.daily || {});
    } catch (error) {
        console.error(`Météo indisponible pour ${city}:`, error.message);
        return null;
    }
}

module.exports = { formatWeather, geocodeCity, getDailyWeather };
