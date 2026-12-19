// Doit rester la première ligne : restreint les permissions avant l'ouverture des bases de données.
require('./security_hardening');
require('dotenv').config();
const fs = require('fs');
const {
    ActivityType,
    Client,
    IntentsBitField
} = require('discord.js');
const commandManager = require('./command_manager');
const configManager = require('./config_manager');
const newsConfig = require('./news_config_manager');
const database = require('./database_manager');
const { updateBirthdayRole } = require('./birthday_role');
const { getDailyWeather } = require('./weather_helper');
const { getServerAnniversaryLine } = require('./server_anniversary');
const { sendInParts } = require('./send_in_parts');
const { normalizeTimeZone } = require('./daily_scheduler');
const { buildDailyMessages } = require('./daily_renderer');
const {
    finalizeDailyContent,
    prepareDailyContent,
    resolveGuildSections
} = require('./daily_pipeline');
const { createDailyScheduler } = require('./daily_scheduler');

const config = fs.existsSync('./config.json') ? require('./config.json') : {};
const token = process.env.DISCORD_TOKEN || '';
const channelId = process.env.channelId || process.env.CHANNEL_ID || config.channelId;
// Par défaut, le bot ne déclenche AUCUNE mention (@everyone, @here, rôles, utilisateurs).
// Le message quotidien précise lui-même les mentions autorisées (voir daily_renderer.js).
const client = new Client({
    intents: [
        IntentsBitField.Flags.Guilds,
        IntentsBitField.Flags.GuildMessages,
        IntentsBitField.Flags.MessageContent
    ],
    allowedMentions: { parse: [] }
});

// Une promesse rejetée dans un listener ne doit pas faire tomber tout le bot.
process.on('unhandledRejection', (reason) => {
    console.error('Promesse rejetée non gérée :', reason);
});

function getActiveServers() {
    const servers = configManager.getAllActiveServers();
    if (servers.length || !channelId) return servers;
    return [{
        guild_id: 'default',
        channel_id: channelId,
        role_id: process.env.ROLE_ID || null,
        timezone: 'Europe/Paris'
    }];
}

// Ne lève jamais d'erreur : un échec ici ne doit pas faire renvoyer le message quotidien.
async function applyBirthdayRole(server, date) {
    if (!server.birthday_role_id) return;
    try {
        const guild = await client.guilds.fetch(server.guild_id);
        const holders = await updateBirthdayRole({
            guild,
            roleId: server.birthday_role_id,
            birthdayUserIds: database.getBirthdaysOn(date, server.guild_id).map(birthday => birthday.user_id),
            previousHolders: configManager.getBirthdayRoleHolders(server)
        });
        configManager.setBirthdayRoleHolders(server.guild_id, holders);
    } catch (error) {
        console.error(`Rôle d'anniversaire non mis à jour sur ${server.guild_id}:`, error.message);
    }
}

async function sendPreparedMessage(server, sections, date) {
    const channel = await client.channels.fetch(server.channel_id);
    if (!channel?.isSendable()) {
        throw new Error(`Canal ${server.channel_id} introuvable ou non accessible`);
    }

    // Les sections propres à un serveur (ex. événements du serveur) sont résolues ici,
    // pour qu'un serveur ne reçoive jamais le contenu d'un autre.
    const guildSections = await resolveGuildSections(sections, date, server.guild_id);
    const disabled = configManager.getDisabledSections(server);
    // /actus desactiver masque aussi les actus du message quotidien.
    if (newsConfig.getNewsConfig(server.guild_id)?.enabled === 0) disabled.add('news');

    const timeZone = normalizeTimeZone(server.timezone || 'Europe/Paris');
    const anniversary = disabled.has('server-anniversary') ? '' : getServerAnniversaryLine(server.guild_id, date, timeZone);
    if (anniversary) {
        // Copie de l'en-tête : les sections préparées sont partagées entre tous les serveurs.
        const index = guildSections.findIndex(section => section.id === 'header');
        if (index !== -1) {
            guildSections[index] = { ...guildSections[index], content: `${guildSections[index].content}\n\n${anniversary}` };
        }
    }

    // Avec une ville configurée, la météo locale remplace l'image météo France.
    const hasCity = server.weather_lat != null && server.weather_lon != null;
    if (hasCity && !disabled.has('weather')) {
        const weather = await getDailyWeather({
            city: server.weather_city,
            latitude: server.weather_lat,
            longitude: server.weather_lon
        }, date, timeZone);
        if (weather) guildSections.push({ id: 'weather', title: 'Météo', content: weather });
    }

    const payloads = buildDailyMessages({
        sections: guildSections.filter(section => !disabled.has(section.id)),
        date,
        roleId: server.role_id,
        botUserId: client.user.id,
        showWeather: !hasCity && !disabled.has('weather')
    });

    const dayKey = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
    await sendInParts(channel, payloads, `${server.guild_id}:${dayKey}`);

    await applyBirthdayRole(server, date);
}

async function sendDailyMessageManually() {
    console.log('=== ENVOI MANUEL DE LA DATE DU JOUR ===');
    const date = new Date();
    const preparation = await prepareDailyContent(date);
    const sections = await finalizeDailyContent(preparation);
    const servers = getActiveServers();

    if (!servers.length) {
        console.warn('Aucun canal configuré pour recevoir les messages.');
        return;
    }

    for (const server of servers) {
        try {
            await sendPreparedMessage(server, sections, date);
        } catch (error) {
            console.error(`Erreur lors de l'envoi au serveur ${server.guild_id}:`, error);
        }
    }
    console.log('=== FIN DE L’ENVOI MANUEL ===');
}

async function sendDailyMessageForServer(guildId) {
    const server = configManager.getServer(guildId);
    if (!server) {
        throw new Error('Aucun canal n’est configuré pour ce serveur. Utilisez /configurer canal.');
    }

    const date = new Date();
    const preparation = await prepareDailyContent(date);
    const sections = await finalizeDailyContent(preparation);
    await sendPreparedMessage(server, sections, date);

    return server;
}

const scheduler = createDailyScheduler({
    getServers: getActiveServers,
    prepare: prepareDailyContent,
    finalize: finalizeDailyContent,
    send: sendPreparedMessage,
    markSent: (server, dateKey) => configManager.markSent(server.guild_id, dateKey)
});

client.once('ready', async readyClient => {
    console.log(`${readyClient.user.username} is ready!`);
    readyClient.user.setPresence({
        activities: [{ name: 'préparer le calendrier 📅', type: ActivityType.Playing }],
        status: 'online'
    });
    await commandManager.init(readyClient);

    if (commandManager.isDevelopmentMode()) {
        await sendDailyMessageManually();
    } else {
        scheduler.start();
        console.log('Planificateur quotidien démarré (préparation l’heure d’avant, envoi à l’heure de chaque serveur).');
    }
});

module.exports = {
    client,
    getActiveServers,
    scheduler,
    sendDailyMessageManually,
    sendDailyMessageForServer,
    sendPreparedMessage
};

if (require.main === module) {
    client.login(token).catch(error => {
        console.error('Échec de connexion à Discord:', error.code || error.message || error);
        process.exitCode = 1;
    });
}
