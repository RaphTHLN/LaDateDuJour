// À charger en TOUT premier (avant dotenv et les modules qui ouvrent les bases de données).
//
// 1. umask 077 : tout fichier créé ensuite par le bot (bases SQLite, fichiers -wal/-shm, logs)
//    n'est lisible que par son propriétaire.
// 2. Les fichiers sensibles déjà existants (secrets, données personnelles) sont restreints
//    s'ils sont accessibles par d'autres utilisateurs de la machine.

const fs = require('fs');
const path = require('path');

try {
    process.umask(0o077);
} catch (error) {
    console.warn(`⚠️  Impossible de restreindre l'umask: ${error.message}`);
}

const root = process.cwd();

function restrict(target, mode) {
    try {
        if (!fs.existsSync(target)) return;
        const current = fs.statSync(target).mode & 0o777;
        if ((current & 0o077) === 0) return; // déjà privé
        fs.chmodSync(target, mode);
        console.log(`🔒 Permissions de ${path.relative(root, target) || target} restreintes (${current.toString(8)} → ${mode.toString(8)})`);
    } catch (error) {
        // Volume monté, système de fichiers sans permissions, autre utilisateur… : on prévient sans bloquer.
        console.warn(`⚠️  ${path.relative(root, target) || target} reste accessible à d'autres utilisateurs (${error.message})`);
    }
}

function hardenSensitiveFiles() {
    restrict(path.join(root, '.env'), 0o600);
    restrict(path.join(root, 'config.json'), 0o600);

    const dataDir = path.join(root, 'data');
    if (!fs.existsSync(dataDir)) return;
    restrict(dataDir, 0o700);
    for (const file of fs.readdirSync(dataDir)) {
        if (/\.db(-wal|-shm|-journal)?$/.test(file)) restrict(path.join(dataDir, file), 0o600);
    }
}

hardenSensitiveFiles();

module.exports = { hardenSensitiveFiles };
