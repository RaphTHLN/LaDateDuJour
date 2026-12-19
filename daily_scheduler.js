const RETRY_INTERVAL_MS = 10 * 60 * 1000;

function getZonedParts(now, timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(now);
    return Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
}

function calendarKey(parts) {
    return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

function nextCalendarKey(parts) {
    const next = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
    return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
}

function dateFromCalendarKey(key) {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
}

// La préparation a lieu l'heure qui précède l'envoi (23 h pour un envoi à minuit).
function isPreparationWindow(parts, sendHour = 0) {
    return parts.hour === (sendHour + 23) % 24;
}

function isSendWindow(parts, sendHour = 0) {
    // Toute l'heure d'envoi sert de fenêtre de rattrapage en cas de démarrage
    // tardif ou de préparation encore active au changement de minute.
    // shortcut: une heure sautée par le passage à l'heure d'été (2 h en Europe fin mars)
    // n'envoie rien ce jour-là ; à gérer si des serveurs choisissent cette heure.
    return parts.hour === sendHour;
}

// Un envoi à minuit se prépare la veille ; à toute autre heure, le jour même.
function preparationTargetKey(parts, sendHour) {
    return sendHour === 0 ? nextCalendarKey(parts) : calendarKey(parts);
}

function normalizeSendHour(value) {
    return Number.isInteger(value) && value >= 0 && value <= 23 ? value : 0;
}

function shouldRetry(lastCycleAt, now) {
    return !lastCycleAt || now.getTime() - lastCycleAt.getTime() >= RETRY_INTERVAL_MS;
}

function normalizeTimeZone(timeZone) {
    try {
        new Intl.DateTimeFormat('fr-FR', { timeZone }).format();
        return timeZone;
    } catch {
        return 'Europe/Paris';
    }
}

function createDailyScheduler({
    getServers,
    prepare,
    finalize,
    send,
    markSent = () => {},
    now = () => new Date(),
    intervalMs = 30000
}) {
    const preparations = new Map();
    const sent = new Set();
    let timer;
    let running = false;

    async function tick() {
        if (running) return;
        running = true;
        try {
            const instant = now();
            const groups = new Map();
            for (const server of getServers()) {
                const timeZone = normalizeTimeZone(server.timezone || 'Europe/Paris');
                const sendHour = normalizeSendHour(server.send_hour);
                const key = `${timeZone}:${sendHour}:${calendarKey(getZonedParts(instant, timeZone))}`;
                const group = groups.get(key) || { timeZone, sendHour, servers: [] };
                group.servers.push(server);
                groups.set(key, group);
            }

            for (const group of groups.values()) {
                const parts = getZonedParts(instant, group.timeZone);
                if (isPreparationWindow(parts, group.sendHour)) {
                    const targetKey = preparationTargetKey(parts, group.sendHour);
                    const existing = preparations.get(targetKey);
                    if (!existing || (existing.pending.size && shouldRetry(existing.lastCycleAt, instant))) {
                        const result = await prepare(dateFromCalendarKey(targetKey), existing || null);
                        preparations.set(targetKey, result);
                    }
                }

                if (isSendWindow(parts, group.sendHour)) {
                    const targetKey = calendarKey(parts);
                    const unsentServers = group.servers.filter(server =>
                        server.last_sent !== targetKey && !sent.has(`${server.guild_id}:${targetKey}`));
                    if (!unsentServers.length) continue;
                    let preparation = preparations.get(targetKey);
                    if (!preparation) preparation = await prepare(dateFromCalendarKey(targetKey), null, { fallbackAI: true });
                    const sections = await finalize(preparation);
                    preparations.set(targetKey, preparation);
                    for (const server of unsentServers) {
                        const sentKey = `${server.guild_id}:${targetKey}`;
                        try {
                            await send(server, sections, preparation.date);
                            sent.add(sentKey);
                            markSent(server, targetKey);
                        } catch (error) {
                            console.error(`Erreur lors de l'envoi au serveur ${server.guild_id}:`, error);
                        }
                    }
                }
            }
        } finally {
            running = false;
        }
    }

    return {
        preparations,
        sent,
        tick,
        start() {
            tick().catch(error => console.error('Erreur du planificateur quotidien:', error));
            timer = setInterval(() => tick().catch(error => console.error('Erreur du planificateur quotidien:', error)), intervalMs);
        },
        stop() {
            if (timer) clearInterval(timer);
        }
    };
}

module.exports = {
    RETRY_INTERVAL_MS,
    calendarKey,
    createDailyScheduler,
    dateFromCalendarKey,
    getZonedParts,
    isPreparationWindow,
    isSendWindow,
    nextCalendarKey,
    normalizeSendHour,
    normalizeTimeZone,
    shouldRetry
};
