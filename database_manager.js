const fs = require("fs");
// Crée le dossier 'data' s'il n'existe pas
const dir = './data';
if (!fs.existsSync(dir)){
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
}

// Pas d'option `verbose` : elle écrirait chaque requête SQL (IDs utilisateurs, dates de naissance) dans les logs.
const db = require('better-sqlite3')('data/database.db');

function init() {
    try {
        db.pragma('journal_mode = WAL');

        // Migration : un anniversaire appartient à un serveur (consentement par serveur).
        // Les anciennes lignes, sans serveur connu, passent sous le guild_id 'legacy' :
        // elles sont conservées mais ne s'affichent nulle part (voir README / commit).
        const birthdayColumns = db.prepare('PRAGMA table_info(anniversaires)').all();
        const needsBirthdayMigration = birthdayColumns.length > 0
            && !birthdayColumns.some(column => column.name === 'guild_id');

        const createBirthdaysTable = () => db.prepare(`
            CREATE TABLE IF NOT EXISTS anniversaires (
                guild_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                jour INTEGER NOT NULL,
                mois INTEGER NOT NULL,
                annee INTEGER,
                PRIMARY KEY (guild_id, user_id)
            );
        `).run();

        if (needsBirthdayMigration) {
            db.transaction(() => {
                db.prepare('ALTER TABLE anniversaires RENAME TO anniversaires_legacy').run();
                createBirthdaysTable();
                db.prepare(`
                    INSERT INTO anniversaires (guild_id, user_id, jour, mois, annee)
                    SELECT 'legacy', user_id, jour, mois, annee FROM anniversaires_legacy
                `).run();
                db.prepare('DROP TABLE anniversaires_legacy').run();
            })();
        } else {
            createBirthdaysTable();
        }

        db.prepare(`
            CREATE TABLE IF NOT EXISTS server_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                jour INTEGER NOT NULL,
                mois INTEGER NOT NULL,
                annee INTEGER NOT NULL,
                description TEXT NOT NULL
            );
        `).run();

        // Migration : les événements sont désormais propres à chaque serveur.
        // Les anciennes lignes (guild_id NULL) ne sont plus affichées nulle part.
        const columns = db.prepare('PRAGMA table_info(server_events)').all();
        if (!columns.some(column => column.name === 'guild_id')) {
            db.prepare('ALTER TABLE server_events ADD COLUMN guild_id TEXT').run();
        }
        db.prepare('CREATE INDEX IF NOT EXISTS idx_server_events_guild ON server_events(guild_id)').run();

        console.log("Base de données initialisée avec succès.");
    } catch (error) {
        console.error("Erreur lors de l'initialisation de la base de données :", error);
    }
}

function getBirthday(jour, mois, guildId) {
    // Sans serveur précis, on ne renvoie rien : jamais les anniversaires d'un autre serveur.
    if (!guildId) return [];
    try {
        const stmt = db.prepare(
            `SELECT user_id, annee, jour, mois
            FROM anniversaires
            WHERE guild_id = ?
            AND (jour = ? OR ? IS NULL)
            AND (mois = ? OR ? IS NULL)`);
        return stmt.all(guildId, jour ?? null, jour ?? null, mois ?? null, mois ?? null);
    } catch (error) {
        console.error("Erreur lors de la récupération des anniversaires :", error);
        return []; // Retourner un tableau vide en cas d'erreur
    }
}

// Anniversaires à fêter à une date donnée. Les années non bissextiles, les personnes
// nées un 29 février sont fêtées le 28.
function getBirthdaysOn(date, guildId) {
    const day = date.getDate();
    const month = date.getMonth() + 1; // JS commence les mois à 0
    const birthdays = getBirthday(day, month, guildId);
    const isLeapYear = new Date(date.getFullYear(), 1, 29).getMonth() === 1;
    if (month === 2 && day === 28 && !isLeapYear) birthdays.push(...getBirthday(29, 2, guildId));
    return birthdays;
}

function addOrUpdateBirthday(guildId, userId, jour, mois, annee) {
    if (!guildId) throw new Error('guildId requis pour enregistrer un anniversaire');
    // 'INSERT ... ON CONFLICT' permet de faire un 'UPSERT' (UPDATE or INSERT)
    const stmt = db.prepare(`
        INSERT INTO anniversaires (guild_id, user_id, jour, mois, annee)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(guild_id, user_id) DO UPDATE SET
            jour = excluded.jour,
            mois = excluded.mois,
            annee = excluded.annee;
    `);
    stmt.run(guildId, userId, jour, mois, annee);
}

function getBirthdayForUser(guildId, userId) {
    if (!guildId) return undefined;
    const stmt = db.prepare('SELECT jour, mois, annee FROM anniversaires WHERE guild_id = ? AND user_id = ?');
    return stmt.get(guildId, userId); // .get() retourne la première ligne trouvée
}

function deleteBirthday(guildId, userId) {
    const stmt = db.prepare('DELETE FROM anniversaires WHERE guild_id = ? AND user_id = ?');
    return stmt.run(guildId, userId);
}

function getServerEvents(jour, mois, guildId) {
    // Sans serveur précis, on ne renvoie rien : jamais d'événements d'un autre serveur.
    if (!guildId) return [];
    try {
        const stmt = db.prepare(
            `SELECT id, jour, mois, annee, description
            FROM server_events
            WHERE guild_id = ?
            AND (jour = ? OR ? IS NULL)
            AND (mois = ? OR ? IS NULL)`
        );
        const rows = stmt.all(guildId, jour ?? null, jour ?? null, mois ?? null, mois ?? null);

        return rows;
    } catch (error) {
        console.error("Erreur lors de la récupération des événements historiques :", error);
        return []; // Retourner un tableau vide en cas d'erreur
    }
}

function addServerEvent(guildId, jour, mois, annee, description) {
    if (!guildId) throw new Error('guildId requis pour ajouter un événement');
    const stmt = db.prepare(`
        INSERT INTO server_events (guild_id, jour, mois, annee, description)
        VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(guildId, jour, mois, annee, description);
}

function deleteServerEvent(id, guildId) {
    // Le guild_id dans la clause WHERE empêche de supprimer l'événement d'un autre serveur.
    const stmt = db.prepare('DELETE FROM server_events WHERE id = ? AND guild_id = ?');
    return stmt.run(id, guildId);
}

// Supprime toutes les données d'un serveur (quand le bot en est retiré).
function deleteGuildData(guildId) {
    if (!guildId) return { birthdays: 0, events: 0 };
    return db.transaction(() => ({
        birthdays: db.prepare('DELETE FROM anniversaires WHERE guild_id = ?').run(guildId).changes,
        events: db.prepare('DELETE FROM server_events WHERE guild_id = ?').run(guildId).changes
    }))();
}

init();

module.exports = {
    getBirthday,
    getBirthdaysOn,
    addOrUpdateBirthday,
    getBirthdayForUser,
    deleteBirthday,
    getServerEvents,
    addServerEvent,
    deleteServerEvent,
    deleteGuildData
};