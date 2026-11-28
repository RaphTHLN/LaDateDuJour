const db = require('../database_manager');

// Ce module est généré pour chaque serveur : les événements d'un serveur
// ne doivent jamais être diffusés sur un autre.
module.exports.perGuild = true;

module.exports.getSection = async (date, context = {}) => {
    const { guildId } = context;
    if (!guildId) {
        return "";
    }

    const events = db.getServerEvents(date.getDate(), date.getMonth() + 1, guildId);
    if (!events || events.length === 0) {
        return null;
    }

    const eventsText = events
        .map(e => `**${e.annee}** : ${e.description}`)
        .join('\n');

    return { id: 'server-events', title: 'Événements du serveur', content: eventsText };
}
