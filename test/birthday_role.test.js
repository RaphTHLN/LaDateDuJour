const test = require('node:test');
const assert = require('node:assert/strict');
const { updateBirthdayRole } = require('../birthday_role');

test('le rôle passe des fêtés de la veille à ceux du jour', async () => {
    const calls = [];
    const originalConsoleError = console.error;
    console.error = () => {};
    const guild = {
        members: {
            addRole: async ({ user, role }) => {
                if (user === 'parti') throw new Error('Unknown Member');
                calls.push(`+${user}:${role}`);
            },
            removeRole: async ({ user, role }) => { calls.push(`-${user}:${role}`); }
        }
    };

    try {
        const holders = await updateBirthdayRole({
            guild,
            roleId: 'R',
            birthdayUserIds: ['toujours', 'nouveau', 'parti'],
            previousHolders: ['hier', 'toujours']
        });
        assert.deepEqual(calls, ['-hier:R', '+toujours:R', '+nouveau:R']);
        assert.deepEqual(holders, ['toujours', 'nouveau'], 'un membre parti ne bloque pas les autres');
    } finally {
        console.error = originalConsoleError;
    }
});
