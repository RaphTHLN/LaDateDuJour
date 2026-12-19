const test = require('node:test');
const assert = require('node:assert/strict');
const { sendInParts } = require('../send_in_parts');

test('après un échec, la nouvelle tentative reprend à la partie qui a échoué', async () => {
    const log = console.log;
    console.log = () => {};
    const sent = [];
    let failOnce = true;
    const channel = {
        id: 'salon',
        send: async payload => {
            if (payload === 'partie 2' && failOnce) {
                failOnce = false;
                throw new Error('Discord indisponible');
            }
            sent.push(payload);
        }
    };
    const payloads = ['partie 1', 'partie 2', 'partie 3'];

    try {
        await assert.rejects(sendInParts(channel, payloads, 'g:2026-12-19'));
        assert.deepEqual(sent, ['partie 1']);

        await sendInParts(channel, payloads, 'g:2026-12-19');
        assert.deepEqual(sent, ['partie 1', 'partie 2', 'partie 3'], 'la partie 1 n’est pas republiée');

        await sendInParts(channel, payloads, 'g:2026-12-19');
        assert.equal(sent.length, 6, 'un envoi terminé repart de zéro (ex. /testerjour relancé)');
    } finally {
        console.log = log;
    }
});
