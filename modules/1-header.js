// Prénoms fêtés chaque jour : calendrier « Fêtes à souhaiter » de FreeBSD/DragonFlyBSD
// (usr.bin/calendar/calendars/fr_FR.UTF-8/calendar.fetes, licence BSD).
const fetesPrenoms = require('../fetes_prenoms.json');

const options = { day: 'numeric', month: 'long', year: 'numeric' };
const options2 = { day: 'numeric', month: 'long' };
const listFormat = new Intl.ListFormat('fr', { type: 'conjunction' });

function getNameDayLine(date) {
    // Les premiers prénoms de la liste sont les principaux du jour.
    const names = (fetesPrenoms[`${date.getDate()}-${date.getMonth() + 1}`] || []).slice(0, 3);
    return names.length ? `\n\n## Bonne fête aux ${listFormat.format(names)} ! 💐` : '';
}

module.exports.getSection = async (date) => {
    return {
        id: 'header',
        content: `# Nous sommes le ${date.toLocaleDateString('fr-FR', options)} ! <a:cat:1310685205547323432>\n\n## Bon anniversaire à ceux qui sont nés un ${date.toLocaleDateString('fr-FR', options2)} ! 🎉${getNameDayLine(date)}`
    };
};
