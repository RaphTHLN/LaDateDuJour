const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dir = './data';
if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir);
}

const db = new Database(path.join(dir, 'config.db'));

// Sections du message quotidien qu'un serveur peut masquer (l'en-tête reste toujours affiché).
const OPTIONAL_SECTIONS = {
    'events': 'Événements historiques',
    'server-events': 'Événements du serveur',
    'births': 'Naissances célèbres',
    'server-birthdays': 'Anniversaires du serveur',
    'server-anniversary': 'Anniversaire de création du serveur',
    'animal-crossing': 'Animal Crossing',
    'deaths': 'Décès',
    'celebrations': 'Fêtes et journées',
    'news': 'Actualités',
    'weather': 'Météo'
};

function init() {
    try {
        db.pragma('journal_mode = WAL');

        db.prepare(`
            CREATE TABLE IF NOT EXISTS servers (
                guild_id TEXT PRIMARY KEY,
                channel_id TEXT NOT NULL,
                enabled BOOLEAN DEFAULT 1,
                role_id TEXT,
                timezone TEXT DEFAULT 'Europe/Paris',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `).run();

        // Colonnes ajoutées après coup : créées au démarrage si la base est plus ancienne.
        const addedColumns = {
            // Date (AAAA-MM-JJ) du dernier message envoyé : un redémarrage après minuit ne renvoie pas le message.
            last_sent: 'TEXT',
            // On stocke les sections masquées : une nouvelle section est donc active par défaut partout.
            disabled_sections: "TEXT NOT NULL DEFAULT ''",
            birthday_role_id: 'TEXT',
            // Membres qui ont reçu le rôle d'anniversaire, pour le leur retirer ensuite.
            birthday_role_holders: "TEXT NOT NULL DEFAULT ''",
            // Heure locale d'envoi du message quotidien (0 = minuit).
            send_hour: 'INTEGER NOT NULL DEFAULT 0',
            // Ville de la météo locale (sans ville : image météo France).
            weather_city: 'TEXT',
            weather_lat: 'REAL',
            weather_lon: 'REAL'
        };
        const existing = new Set(db.prepare('PRAGMA table_info(servers)').all().map(column => column.name));
        for (const [name, definition] of Object.entries(addedColumns)) {
            if (!existing.has(name)) db.prepare(`ALTER TABLE servers ADD COLUMN ${name} ${definition}`).run();
        }

        console.log("Config database initialisée avec succès.");
    } catch (error) {
        console.error("Erreur lors de l'initialisation du config :", error);
    }
}

function addOrUpdateServer(guildId, channelId, roleId = null, timezone = 'Europe/Paris') {
    try {
        const stmt = db.prepare(`
            INSERT INTO servers (guild_id, channel_id, role_id, timezone)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(guild_id) DO UPDATE SET
                channel_id = excluded.channel_id,
                role_id = excluded.role_id,
                timezone = excluded.timezone,
                updated_at = CURRENT_TIMESTAMP
        `);

        stmt.run(guildId, channelId, roleId, timezone);
        console.log(`Serveur ${guildId} configuré`);
    } catch (error) {
        console.error("Erreur lors de l'ajout du serveur :", error);
    }
}


function getServer(guildId) {
    try {
        const stmt = db.prepare('SELECT * FROM servers WHERE guild_id = ?');
        return stmt.get(guildId);
    } catch (error) {
        console.error("Erreur lors de la récupération du serveur :", error);
        return null;
    }
}


function getAllActiveServers() {
    try {
        const stmt = db.prepare('SELECT * FROM servers WHERE enabled = 1');
        return stmt.all();
    } catch (error) {
        console.error("Erreur lors de la récupération des serveurs :", error);
        return [];
    }
}


function disableServer(guildId) {
    try {
        const stmt = db.prepare('UPDATE servers SET enabled = 0 WHERE guild_id = ?');
        stmt.run(guildId);
        console.log(`Serveur ${guildId} désactivé`);
    } catch (error) {
        console.error("Erreur lors de la désactivation du serveur :", error);
    }
}


function enableServer(guildId) {
    try {
        const stmt = db.prepare('UPDATE servers SET enabled = 1 WHERE guild_id = ?');
        stmt.run(guildId);
        console.log(`Serveur ${guildId} activé`);
    } catch (error) {
        console.error("Erreur lors de l'activation du serveur :", error);
    }
}


function getDisabledSections(server) {
    return new Set((server?.disabled_sections || '').split(',').filter(Boolean));
}


function setSectionEnabled(guildId, sectionId, enabled) {
    if (!(sectionId in OPTIONAL_SECTIONS)) throw new Error(`Section inconnue : ${sectionId}`);
    const disabled = getDisabledSections(getServer(guildId));
    if (enabled) disabled.delete(sectionId);
    else disabled.add(sectionId);
    db.prepare('UPDATE servers SET disabled_sections = ? WHERE guild_id = ?').run([...disabled].join(','), guildId);
    return disabled;
}


function getBirthdayRoleHolders(server) {
    return (server?.birthday_role_holders || '').split(',').filter(Boolean);
}


function setBirthdayRoleHolders(guildId, userIds) {
    db.prepare('UPDATE servers SET birthday_role_holders = ? WHERE guild_id = ?').run(userIds.join(','), guildId);
}


// Changer de rôle repart d'une liste de porteurs vide : l'appelant retire l'ancien rôle.
function setBirthdayRole(guildId, roleId) {
    db.prepare("UPDATE servers SET birthday_role_id = ?, birthday_role_holders = '' WHERE guild_id = ?").run(roleId, guildId);
}


function setSendHour(guildId, hour) {
    db.prepare('UPDATE servers SET send_hour = ? WHERE guild_id = ?').run(hour, guildId);
}


// place : { name, latitude, longitude } renvoyé par le géocodage, ou null pour revenir à la météo France.
function setWeatherCity(guildId, place) {
    db.prepare('UPDATE servers SET weather_city = ?, weather_lat = ?, weather_lon = ? WHERE guild_id = ?')
        .run(place?.name ?? null, place?.latitude ?? null, place?.longitude ?? null, guildId);
}


function markSent(guildId, dateKey) {
    db.prepare('UPDATE servers SET last_sent = ? WHERE guild_id = ?').run(dateKey, guildId);
}


function deleteServer(guildId) {
    try {
        const stmt = db.prepare('DELETE FROM servers WHERE guild_id = ?');
        stmt.run(guildId);
        console.log(`Serveur ${guildId} supprimé`);
    } catch (error) {
        console.error("Erreur lors de la suppression du serveur :", error);
    }
}

init();

module.exports = {
    OPTIONAL_SECTIONS,
    getDisabledSections,
    setSectionEnabled,
    getBirthdayRoleHolders,
    setBirthdayRoleHolders,
    setBirthdayRole,
    setSendHour,
    setWeatherCity,
    addOrUpdateServer,
    getServer,
    getAllActiveServers,
    disableServer,
    enableServer,
    markSent,
    deleteServer
};
