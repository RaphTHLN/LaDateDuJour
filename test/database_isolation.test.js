const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// database_manager ouvre ./data/database.db relativement au dossier courant :
// on se place dans un dossier temporaire, avec une base à l'ANCIEN schéma pour tester la migration.
const workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lddj-db-'));
fs.mkdirSync(path.join(workdir, 'data'));
process.chdir(workdir);

const Database = require('better-sqlite3');
const legacy = new Database(path.join('data', 'database.db'));
legacy.exec(`
    CREATE TABLE anniversaires (user_id TEXT PRIMARY KEY, jour INTEGER NOT NULL, mois INTEGER NOT NULL, annee INTEGER);
    INSERT INTO anniversaires VALUES ('legacy-user', 1, 1, 1990);
    CREATE TABLE server_events (id INTEGER PRIMARY KEY AUTOINCREMENT, jour INTEGER NOT NULL, mois INTEGER NOT NULL, annee INTEGER NOT NULL, description TEXT NOT NULL);
    INSERT INTO server_events (jour, mois, annee, description) VALUES (1, 1, 2020, 'ancien événement global');
`);
legacy.close();

const log = console.log;
console.log = () => {};
const db = require('../database_manager');
console.log = log;

test.after(() => fs.rmSync(workdir, { recursive: true, force: true }));

test('migration : les anciennes données ne sont visibles dans aucun serveur', () => {
    assert.equal(db.getBirthday(1, 1, 'A').length, 0);
    assert.equal(db.getServerEvents(1, 1, 'A').length, 0);
    assert.equal(db.getBirthday(1, 1, 'legacy').length, 1, 'la ligne est conservée sous « legacy »');
});

test('les événements sont isolés par serveur', () => {
    db.addServerEvent('A', 5, 5, 2025, 'event A');
    db.addServerEvent('B', 5, 5, 2025, 'event B');
    assert.deepEqual(db.getServerEvents(5, 5, 'A').map(e => e.description), ['event A']);
    assert.deepEqual(db.getServerEvents(5, 5, 'B').map(e => e.description), ['event B']);
    assert.equal(db.getServerEvents(5, 5, 'C').length, 0);
    assert.equal(db.getServerEvents(5, 5, undefined).length, 0);
});

test('un serveur ne peut pas supprimer l’événement d’un autre', () => {
    const idB = db.getServerEvents(5, 5, 'B')[0].id;
    assert.equal(db.deleteServerEvent(idB, 'A').changes, 0);
    assert.equal(db.deleteServerEvent(idB, 'B').changes, 1);
});

test('les anniversaires sont isolés par serveur', () => {
    db.addOrUpdateBirthday('A', 'u1', 7, 7, 2000);
    db.addOrUpdateBirthday('B', 'u2', 7, 7, null);
    assert.deepEqual(db.getBirthday(7, 7, 'A').map(b => b.user_id), ['u1']);
    assert.deepEqual(db.getBirthday(7, 7, 'B').map(b => b.user_id), ['u2']);
    assert.equal(db.getBirthday(null, null, 'C').length, 0, 'une recherche sans filtre ne sort pas du serveur');
    assert.equal(db.getBirthday(7, 7, undefined).length, 0);
});

test('un même utilisateur peut avoir un anniversaire différent par serveur', () => {
    db.addOrUpdateBirthday('A', 'u3', 1, 2, 2001);
    db.addOrUpdateBirthday('B', 'u3', 3, 4, 2001);
    assert.equal(db.getBirthdayForUser('A', 'u3').jour, 1);
    assert.equal(db.getBirthdayForUser('B', 'u3').jour, 3);
    assert.equal(db.deleteBirthday('A', 'u3').changes, 1);
    assert.equal(db.getBirthdayForUser('B', 'u3').jour, 3, 'la suppression sur A ne touche pas B');
});

test('quitter un serveur supprime ses données uniquement', () => {
    db.addServerEvent('Z', 9, 9, 2025, 'event Z');
    db.addOrUpdateBirthday('Z', 'uz', 9, 9, null);
    assert.deepEqual(db.deleteGuildData('Z'), { birthdays: 1, events: 1 });
    assert.equal(db.getBirthday(9, 9, 'Z').length, 0);
    assert.equal(db.getBirthday(7, 7, 'A').length, 1, 'les autres serveurs sont intacts');
});

test('un anniversaire du 29 février est fêté le 28 les années non bissextiles', async () => {
    const { getSection } = require('../modules/5-naissances-serveur');
    db.addOrUpdateBirthday('F', 'bissextile', 29, 2, 2000);
    assert.match((await getSection(new Date(2027, 1, 28, 12), { guildId: 'F' })).content, /bissextile/);
    assert.equal(await getSection(new Date(2028, 1, 28, 12), { guildId: 'F' }), null);
    assert.match((await getSection(new Date(2028, 1, 29, 12), { guildId: 'F' })).content, /bissextile/);
});

test('/anniversaire prochains liste les 7 prochains jours du serveur uniquement', () => {
    const { listUpcomingBirthdays } = require('../slashCommands/anniversaire');
    db.addOrUpdateBirthday('U', 'jour-meme', 26, 2, null);
    db.addOrUpdateBirthday('U', 'bissextile', 29, 2, 1996);
    db.addOrUpdateBirthday('U', 'trop-loin', 6, 3, null);
    db.addOrUpdateBirthday('V', 'autre-serveur', 27, 2, null);

    const lines = listUpcomingBirthdays('U', new Date('2027-02-26T10:00:00Z'));
    assert.equal(lines.length, 2);
    assert.match(lines[0], /Aujourd'hui.*<@jour-meme>/);
    assert.match(lines[1], /28 février.*<@bissextile>/, 'le 29 février est fêté le 28 en 2027');
});
