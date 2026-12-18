const db = require("../database_manager")


// Section propre à chaque serveur : un serveur ne reçoit que les anniversaires de ses membres.
module.exports.perGuild = true;

module.exports.getSection = async (date, context = {}) => {
    const { guildId } = context;
    if (!guildId) return null;

    const birthdays = db.getBirthday(date.getDate(), date.getMonth() + 1, guildId); // JS start month indexing at 0
    // Année non bissextile : les personnes nées un 29 février sont fêtées le 28.
    const isLeapYear = new Date(date.getFullYear(), 1, 29).getMonth() === 1;
    if (date.getMonth() === 1 && date.getDate() === 28 && !isLeapYear) {
        birthdays.push(...db.getBirthday(29, 2, guildId));
    }

    let anniversairesMessage = '';
    for (const element of birthdays) {
        anniversairesMessage += `**${element.annee ? element.annee : '????'}** : C'est l'anniversaire de <@${element.user_id}> ! ${element.annee ? date.getFullYear() - element.annee + " ans déjà !" : ""}\n`;
    }
    
    return anniversairesMessage
        ? { id: 'server-birthdays', title: 'Anniversaires du serveur', content: anniversairesMessage.trim() }
        : null;

};
