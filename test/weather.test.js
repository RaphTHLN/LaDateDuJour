const test = require('node:test');
const assert = require('node:assert/strict');
const { formatWeather } = require('../weather_helper');

test('la prévision Open-Meteo est résumée en une ligne', () => {
    assert.equal(
        formatWeather('Lausanne', {
            weather_code: [80],
            temperature_2m_min: [5.3],
            temperature_2m_max: [8.6],
            precipitation_probability_max: [100]
        }),
        '**Lausanne** : 🌦️ Averses, de 5 °C à 9 °C, risque de précipitations 100 %'
    );
});

test('un code inconnu ou des températures absentes ne cassent pas le message', () => {
    assert.match(formatWeather('X', { weather_code: [42], temperature_2m_min: [1], temperature_2m_max: [2] }), /🌡️ Prévision, de 1 °C à 2 °C$/);
    assert.equal(formatWeather('X', { weather_code: [0] }), null);
});
