const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// config_manager ouvre ./data/config.db relativement au dossier courant.
const workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lddj-config-'));
process.chdir(workdir);
const log = console.log;
console.log = () => {};
const config = require(path.join(__dirname, '..', 'config_manager'));
const { buildDailyMessages } = require(path.join(__dirname, '..', 'daily_renderer'));
console.log = log;

test.after(() => fs.rmSync(workdir, { recursive: true, force: true }));

test('les sections masquées sont propres à chaque serveur', () => {
    config.addOrUpdateServer('A', 'c1');
    config.addOrUpdateServer('B', 'c2');
    assert.equal(config.getDisabledSections(config.getServer('A')).size, 0, 'tout est affiché par défaut');

    config.setSectionEnabled('A', 'news', false);
    config.setSectionEnabled('A', 'deaths', false);
    config.setSectionEnabled('A', 'deaths', true);
    assert.deepEqual([...config.getDisabledSections(config.getServer('A'))], ['news']);
    assert.equal(config.getDisabledSections(config.getServer('B')).size, 0);
    assert.throws(() => config.setSectionEnabled('A', 'header', false), /Section inconnue/);
});

test('la météo peut être retirée du message', () => {
    const build = showWeather => JSON.stringify(buildDailyMessages({
        sections: [{ id: 'header', content: '# Test' }],
        date: new Date(2026, 7, 22, 12),
        botUserId: '1',
        showWeather
    }));
    assert.match(build(true), /meteo-express\.com\/wp-content/);
    assert.doesNotMatch(build(false), /meteo-express\.com\/wp-content/);
});
