// Nombre de parties déjà envoyées, par serveur et par jour : une nouvelle tentative
// reprend à la partie suivante au lieu de republier les premières.
// shortcut: compteur en mémoire, un redémarrage pile entre deux parties republie la première ; à stocker en base si ça arrive.
const progress = new Map();

async function sendInParts(channel, payloads, key) {
    for (let index = progress.get(key) ?? 0; index < payloads.length; index++) {
        await channel.send(payloads[index]);
        progress.set(key, index + 1);
        console.log(`Message ${index + 1}/${payloads.length} envoyé dans ${channel.id}`);
    }
    progress.delete(key);
}

module.exports = { sendInParts };
