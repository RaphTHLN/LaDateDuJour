// Donne le rôle d'anniversaire aux membres fêtés aujourd'hui et le retire aux porteurs précédents.
// Les porteurs sont mémorisés en base, ce qui évite l'intent privilégié GuildMembers.
// Renvoie la nouvelle liste des porteurs. Une erreur sur un membre (parti du serveur,
// permission manquante) est journalisée sans bloquer les autres.
async function updateBirthdayRole({ guild, roleId, birthdayUserIds, previousHolders }) {
    const today = new Set(birthdayUserIds);
    for (const userId of previousHolders) {
        if (today.has(userId)) continue;
        await guild.members.removeRole({ user: userId, role: roleId, reason: 'Fin de l’anniversaire' })
            .catch(error => console.error(`Rôle d'anniversaire non retiré à ${userId}:`, error.message));
    }

    const holders = [];
    for (const userId of today) {
        try {
            await guild.members.addRole({ user: userId, role: roleId, reason: 'Anniversaire' });
            holders.push(userId);
        } catch (error) {
            console.error(`Rôle d'anniversaire non donné à ${userId}:`, error.message);
        }
    }
    return holders;
}

module.exports = { updateBirthdayRole };
