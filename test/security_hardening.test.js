const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lddj-perm-'));
fs.mkdirSync(path.join(workdir, 'data'), { mode: 0o777 });
for (const file of ['.env', 'config.json', 'data/config.db', 'data/database.db-wal']) {
    fs.writeFileSync(path.join(workdir, file), 'x');
    fs.chmodSync(path.join(workdir, file), 0o777);
}
fs.chmodSync(path.join(workdir, 'data'), 0o777);
process.chdir(workdir);

const log = console.log;
console.log = () => {};
require('../security_hardening');
console.log = log;

test.after(() => fs.rmSync(workdir, { recursive: true, force: true }));

const mode = file => fs.statSync(path.join(workdir, file)).mode & 0o777;

test('les secrets et bases de données ne sont plus accessibles aux autres utilisateurs', () => {
    assert.equal(mode('.env'), 0o600);
    assert.equal(mode('config.json'), 0o600);
    assert.equal(mode('data/config.db'), 0o600);
    assert.equal(mode('data/database.db-wal'), 0o600);
    assert.equal(mode('data'), 0o700);
});

test('les nouveaux fichiers sont créés en privé (umask 077)', () => {
    const file = path.join(workdir, 'nouveau.txt');
    fs.writeFileSync(file, 'x');
    assert.equal(fs.statSync(file).mode & 0o077, 0);
});
