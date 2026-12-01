const encoder = new TextEncoder();
const decoder = new TextDecoder();
const ITERATIONS = 310_000;
const DEVICE_KEY_DATABASE = 'portal72-login-helper';
const DEVICE_KEY_STORE = 'device-keys';
const DEVICE_KEY_ID = 'auto-unlock';

export function normalizeCredentialRecords(records) {
  const saved = records && typeof records === 'object' ? records : {};
  const legacyMoes = saved.moes
    ?? (saved.gmail?.username ? saved.gmail : saved.mozaik ?? saved.gmail ?? {});
  const legacyMedle = saved.medle ?? {};
  const legacyEsis = saved.esis ?? saved.lms ?? {};
  return {
    moes: {
      username: saved.moes_id ?? legacyMoes.username ?? '',
      password: saved.moes_pass ?? legacyMoes.password ?? '',
    },
    medle: {
      username: saved.medle_id ?? legacyMedle.username ?? '',
      password: saved.medle_pass ?? legacyMedle.password ?? '',
    },
    esis: {
      username: saved.esis_id ?? legacyEsis.username ?? '',
      password: saved.esis_pass ?? legacyEsis.password ?? '',
    },
  };
}

function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function deriveKey(passphrase, salt) {
  const material = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptVault(passphrase, records) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(records)),
  );
  return { version: 1, salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

export async function decryptVault(passphrase, vault) {
  if (!vault || vault.version !== 1) throw new Error('Vault формат дэмжигдэхгүй байна.');
  const key = await deriveKey(passphrase, fromBase64(vault.salt));
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(vault.iv) },
    key,
    fromBase64(vault.ciphertext),
  );
  return JSON.parse(decoder.decode(plaintext));
}

function openDeviceKeyDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DEVICE_KEY_DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DEVICE_KEY_STORE)) {
        request.result.createObjectStore(DEVICE_KEY_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Төхөөрөмжийн түлхүүрийн сан нээгдсэнгүй.'));
    request.onblocked = () => reject(new Error('Төхөөрөмжийн түлхүүрийн сан түгжигдсэн байна.'));
  });
}

async function deviceKeyRequest(mode, operation) {
  const database = await openDeviceKeyDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(DEVICE_KEY_STORE, mode);
    let result;
    const request = operation(transaction.objectStore(DEVICE_KEY_STORE));
    request.onsuccess = () => {
      result = request.result;
    };
    request.onerror = () => reject(request.error ?? new Error('Төхөөрөмжийн түлхүүрийн үйлдэл амжилтгүй.'));
    transaction.oncomplete = () => {
      database.close();
      resolve(result);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Төхөөрөмжийн түлхүүрийн үйлдэл амжилтгүй.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Төхөөрөмжийн түлхүүрийн үйлдэл цуцлагдлаа.'));
    };
  });
}

async function getOrCreateDeviceKey() {
  const existingKey = await deviceKeyRequest('readonly', (store) => store.get(DEVICE_KEY_ID));
  if (existingKey) return existingKey;

  const deviceKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  try {
    await deviceKeyRequest('readwrite', (store) => store.add(deviceKey, DEVICE_KEY_ID));
    return deviceKey;
  } catch (error) {
    if (error?.name !== 'ConstraintError') throw error;
    const racedKey = await deviceKeyRequest('readonly', (store) => store.get(DEVICE_KEY_ID));
    if (!racedKey) throw error;
    return racedKey;
  }
}

export async function encryptDevicePassphrase(passphrase) {
  if (typeof passphrase !== 'string' || !passphrase) {
    throw new Error('Мастер нууц үг хоосон байна.');
  }
  const key = await getOrCreateDeviceKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(passphrase),
  );
  return { version: 1, iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

export async function decryptDevicePassphrase(encryptedPassphrase) {
  if (!encryptedPassphrase || encryptedPassphrase.version !== 1) {
    throw new Error('Автоматаар нээх тохиргооны формат буруу байна.');
  }
  const key = await deviceKeyRequest('readonly', (store) => store.get(DEVICE_KEY_ID));
  if (!key) throw new Error('Автоматаар нээх төхөөрөмжийн түлхүүр олдсонгүй.');
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(encryptedPassphrase.iv) },
    key,
    fromBase64(encryptedPassphrase.ciphertext),
  );
  return decoder.decode(plaintext);
}

export async function deleteDeviceUnlockKey() {
  await deviceKeyRequest('readwrite', (store) => store.delete(DEVICE_KEY_ID));
}
