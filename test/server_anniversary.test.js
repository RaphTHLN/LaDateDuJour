const test = require('node:test');
const assert = require('node:assert/strict');
const { SnowflakeUtil } = require('discord.js');
const { getServerAnniversaryLine } = require('../server_anniversary');

const guildCreatedOn = iso => SnowflakeUtil.generate({ timestamp: new Date(iso).getTime() }).toString();

test('le serveur est fêté le jour anniversaire de sa création', () => {
    const guildId = guildCreatedOn('2023-12-19T15:00:00Z');
    assert.equal(getServerAnniversaryLine(guildId, new Date(2026, 11, 19, 12), 'Europe/Paris'),
        "## 🥳 Le serveur fête ses 3 ans aujourd'hui !");
    assert.equal(getServerAnniversaryLine(guildId, new Date(2026, 11, 20, 12), 'Europe/Paris'), '');
    assert.equal(getServerAnniversaryLine(guildCreatedOn('2025-12-19T15:00:00Z'), new Date(2026, 11, 19, 12), 'Europe/Paris'),
        "## 🥳 Le serveur fête ses 1 an aujourd'hui !");
});

test('pas de fête le jour de la création, ni pour un identifiant invalide', () => {
    assert.equal(getServerAnniversaryLine(guildCreatedOn('2026-12-19T15:00:00Z'), new Date(2026, 11, 19, 12), 'Europe/Paris'), '');
    assert.equal(getServerAnniversaryLine('default', new Date(2026, 11, 19, 12), 'Europe/Paris'), '');
});

test('le jour de création suit le fuseau du serveur', () => {
    // 23 h 30 UTC le 18 décembre : déjà 0 h 30 le 19 à Paris.
    const guildId = guildCreatedOn('2023-12-18T23:30:00Z');
    assert.notEqual(getServerAnniversaryLine(guildId, new Date(2026, 11, 19, 12), 'Europe/Paris'), '');
    assert.equal(getServerAnniversaryLine(guildId, new Date(2026, 11, 19, 12), 'UTC'), '');
    assert.notEqual(getServerAnniversaryLine(guildId, new Date(2026, 11, 18, 12), 'UTC'), '');
});

test('un serveur créé un 29 février est fêté le 28 les années non bissextiles', () => {
    const guildId = guildCreatedOn('2024-02-29T12:00:00Z');
    assert.match(getServerAnniversaryLine(guildId, new Date(2027, 1, 28, 12), 'UTC'), /3 ans/);
    assert.equal(getServerAnniversaryLine(guildId, new Date(2028, 1, 28, 12), 'UTC'), '');
});
