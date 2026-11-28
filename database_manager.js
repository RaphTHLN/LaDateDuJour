const fs = require("fs");
// Crée le dossier 'data' s'il n'existe pas
const dir = './data';
if (!fs.existsSync(dir)){
    fs.mkdirSync(dir);
}

const db = require('better-sqlite3')('data/database.db', { verbose: console.log });

function init() {
    try {
        db.pragma('journal_mode = WAL');

        const createTableStmt = db.prepare(`
            CREATE TABLE IF NOT EXISTS anniversaires (
                user_id TEXT PRIMARY KEY,
                jour INTEGER NOT NULL,
                mois INTEGER NOT NULL,
                annee INTEGER
            );
        `);
        createTableStmt.run();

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

function getBirthday(jour, mois) {
    try {
        const stmt = db.prepare(
            `SELECT user_id, annee, jour, mois 
            FROM anniversaires 
            WHERE (jour = ? OR ? IS NULL) 
            AND (mois = ? OR ? IS NULL)`);
        const rows = stmt.all(jour, jour, mois, mois); 
        
        // .all() retourne tous les résultats
        return rows;
    } catch (error) {
        console.error("Erreur lors de la récupération des anniversaires :", error);
        return []; // Retourner un tableau vide en cas d'erreur
    }
}
function addOrUpdateBirthday(userId, jour, mois, annee) {
    // 'INSERT ... ON CONFLICT' permet de faire un 'UPSERT' (UPDATE or INSERT)
    // Si user_id existe déjà, il met à jour la ligne, sinon il l'insère.
    const stmt = db.prepare(`
        INSERT INTO anniversaires (user_id, jour, mois, annee) 
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            jour = excluded.jour,
            mois = excluded.mois,
            annee = excluded.annee;
    `);
    stmt.run(userId, jour, mois, annee);
}

function getBirthdayForUser(userId) {
    const stmt = db.prepare('SELECT jour, mois, annee FROM anniversaires WHERE user_id = ?');
    return stmt.get(userId); // .get() retourne la première ligne trouvée
}

function deleteBirthday(userId) {
    const stmt = db.prepare('DELETE FROM anniversaires WHERE user_id = ?');
    return stmt.run(userId);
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

init();

module.exports = {
    getBirthday,
    addOrUpdateBirthday,
    getBirthdayForUser,
    deleteBirthday,
    getServerEvents,
    addServerEvent,
    deleteServerEvent
};