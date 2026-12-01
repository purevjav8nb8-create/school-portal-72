const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'background.js'), 'utf8')
  .replace(/^import\s+\{[\s\S]*?\}\s+from\s+['"]\.\/vault\.js['"];\s*/m, '');

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    async get(key) {
      return values.has(key) ? { [key]: values.get(key) } : {};
    },
    async set(entries) {
      for (const [key, value] of Object.entries(entries)) values.set(key, value);
    },
    async remove(key) {
      values.delete(key);
    },
    values,
  };
}

function createBackground(initialLocal = {}) {
  let onMessage;
  const local = createStorage(initialLocal);
  const session = createStorage();
  let deviceKeyDeleted = false;
  const records = {
    moes: { username: 'teacher', password: 'secret' },
  };
  const context = {
    URL,
    Error,
    chrome: {
      storage: {
        local,
        session: { ...session, setAccessLevel: async () => {} },
      },
      runtime: {
        onInstalled: { addListener() {} },
        onMessage: { addListener(listener) { onMessage = listener; } },
      },
    },
    decryptDevicePassphrase: async (encrypted) => encrypted.ciphertext,
    decryptVault: async (passphrase) => {
      if (passphrase !== 'master passphrase') throw new Error('Invalid passphrase');
      return records;
    },
    deleteDeviceUnlockKey: async () => { deviceKeyDeleted = true; },
    encryptDevicePassphrase: async () => ({ version: 1, ciphertext: 'encrypted-device-secret' }),
    normalizeCredentialRecords: (value) => value,
  };
  vm.runInNewContext(source, context, { filename: 'background.js' });

  function send(message, sender = {}) {
    return new Promise((resolve) => onMessage(message, sender, resolve));
  }

  return { local, session, send, get deviceKeyDeleted() { return deviceKeyDeleted; } };
}

test('remembers the passphrase as ciphertext and removes it when locked', async () => {
  const background = createBackground({
    portal72EncryptedVault: { version: 1 },
  });

  const remembered = await background.send({
    type: 'portal72-remember-device',
    enabled: true,
    passphrase: 'master passphrase',
  });
  assert.equal(remembered.ok, true);
  assert.deepEqual(
    background.local.values.get('portal72RememberedPassphrase'),
    { version: 1, ciphertext: 'encrypted-device-secret' },
  );

  const locked = await background.send({ type: 'portal72-lock' });
  assert.equal(locked.ok, true);
  assert.equal(background.local.values.has('portal72RememberedPassphrase'), false);
  assert.equal(background.deviceKeyDeleted, true);
});

test('restores the remembered vault and returns credentials on an approved sign-in URL', async () => {
  const background = createBackground({
    portal72EncryptedVault: { version: 1 },
    portal72RememberedPassphrase: { version: 1, ciphertext: 'master passphrase' },
  });

  const response = await background.send(
    { type: 'portal72-get-credential' },
    { url: 'https://accounts.google.com/signin/v2/identifier' },
  );

  assert.equal(response.ok, true);
  assert.deepEqual(response.credential, { username: 'teacher', password: 'secret' });
  assert.equal(background.session.values.get('portal72VaultPassphrase'), 'master passphrase');
});

test('does not restore credentials for a non-allowlisted login URL', async () => {
  const background = createBackground({
    portal72EncryptedVault: { version: 1 },
    portal72RememberedPassphrase: { version: 1, ciphertext: 'master passphrase' },
  });

  const response = await background.send(
    { type: 'portal72-get-credential' },
    { url: 'https://example.test/login' },
  );

  assert.equal(response.ok, false);
  assert.equal(background.session.values.has('portal72VaultPassphrase'), false);
});

test('does not authorize sign-in after the remembered vault is locked', async () => {
  const background = createBackground({
    portal72EncryptedVault: { version: 1 },
    portal72RememberedPassphrase: { version: 1, ciphertext: 'master passphrase' },
  });
  const sender = { url: 'https://accounts.google.com/signin/v2/identifier' };

  const beforeLock = await background.send({ type: 'portal72-authorize-submit' }, sender);
  assert.equal(beforeLock.ok, true);

  await background.send({ type: 'portal72-lock' });
  const afterLock = await background.send({ type: 'portal72-authorize-submit' }, sender);
  assert.equal(afterLock.ok, false);
  assert.equal(afterLock.locked, true);
});
