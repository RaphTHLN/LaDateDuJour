const { SnowflakeUtil } = require('discord.js');
const { getZonedParts } = require('./daily_scheduler');

// Ligne « Le serveur fête ses N ans » si la date est l'anniversaire de création du serveur,
// sinon ''. La date de création se lit dans l'identifiant du serveur, sans appel à Discord.
function getServerAnniversaryLine(guildId, date, timeZone) {
    if (!/^\d+$/.test(String(guildId))) return '';
    const created = getZonedParts(new Date(SnowflakeUtil.timestampFrom(guildId)), timeZone);
    const years = date.getFullYear() - created.year;
    if (years < 1) return '';

    // Serveur créé un 29 février : fêté le 28 les années non bissextiles.
    const isLeapYear = new Date(date.getFullYear(), 1, 29).getMonth() === 1;
    const day = created.month === 2 && created.day === 29 && !isLeapYear ? 28 : created.day;
    if (date.getMonth() + 1 !== created.month || date.getDate() !== day) return '';

    return `## 🥳 Le serveur fête ses ${years} an${years > 1 ? 's' : ''} aujourd'hui !`;
}

module.exports = { getServerAnniversaryLine };
