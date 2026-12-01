import {
  decryptDevicePassphrase,
  decryptVault,
  deleteDeviceUnlockKey,
  encryptDevicePassphrase,
  normalizeCredentialRecords,
} from './vault.js';

const SESSION_KEY = 'portal72VaultPassphrase';
const VAULT_KEY = 'portal72EncryptedVault';
const REMEMBERED_PASSPHRASE_KEY = 'portal72RememberedPassphrase';
let lockRequested = false;

function credentialSlotForUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:') return null;
  const { hostname, pathname, searchParams } = url;
  if (hostname === 'accounts.google.com'
    && (/^\/(?:signin|v3\/signin)\//i.test(pathname) || /^\/ServiceLogin$/i.test(pathname))) {
    return 'moes';
  }
  if ((hostname === 'mozaweb.mn' || hostname === 'www.mozaweb.mn')
    && pathname.toLowerCase() === '/user.php'
    && searchParams.get('cmd') === 'login') {
    return 'moes';
  }
  if (hostname === 'login.microsoftonline.com'
    && /^\/[^/]+\/(?:login|oauth2)(?:\/|$)/i.test(pathname)) {
    return 'medle';
  }
  if (hostname === 'login.live.com'
    && /^\/(?:login\.srf|oauth20_authorize\.srf|ppsecure\/post\.srf)$/i.test(pathname)) {
    return 'medle';
  }
  if (hostname === 'ub72.nuudelms.mn' && /^\/login\/?$/i.test(pathname)) {
    return 'esis';
  }
  return null;
}

async function restrictSessionStorage() {
  await chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
}

async function getActivePassphrase() {
  if (lockRequested) return null;
  const { [SESSION_KEY]: sessionPassphrase } = await chrome.storage.session.get(SESSION_KEY);
  if (lockRequested) return null;
  if (sessionPassphrase) return sessionPassphrase;

  const { [REMEMBERED_PASSPHRASE_KEY]: encryptedPassphrase } = await chrome.storage.local.get(REMEMBERED_PASSPHRASE_KEY);
  if (!encryptedPassphrase) return null;
  const passphrase = await decryptDevicePassphrase(encryptedPassphrase);
  if (lockRequested) return null;
  const { [VAULT_KEY]: vault } = await chrome.storage.local.get(VAULT_KEY);
  if (!vault) throw new Error('Vault олдсонгүй.');
  await chrome.storage.session.set({ [SESSION_KEY]: passphrase });
  if (lockRequested) {
    await chrome.storage.session.remove(SESSION_KEY);
    return null;
  }
  return passphrase;
}

async function setRememberedPassphrase(passphrase) {
  const { [VAULT_KEY]: vault } = await chrome.storage.local.get(VAULT_KEY);
  if (!vault) throw new Error('Vault олдсонгүй.');
  await decryptVault(passphrase, vault);
  const encryptedPassphrase = await encryptDevicePassphrase(passphrase);
  await chrome.storage.local.set({ [REMEMBERED_PASSPHRASE_KEY]: encryptedPassphrase });
}

async function clearRememberedPassphrase() {
  await chrome.storage.local.remove(REMEMBERED_PASSPHRASE_KEY);
  await deleteDeviceUnlockKey();
}

chrome.runtime.onInstalled.addListener(() => {
  void restrictSessionStorage();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'portal72-unlock' && typeof message.passphrase === 'string') {
    void (async () => {
      try {
        const { [VAULT_KEY]: vault } = await chrome.storage.local.get(VAULT_KEY);
        if (!vault) throw new Error('Vault хараахан үүсгээгүй байна.');
        await decryptVault(message.passphrase, vault);
        await chrome.storage.session.set({ [SESSION_KEY]: message.passphrase });
        lockRequested = false;
        sendResponse({ ok: true });
      } catch {
        sendResponse({ ok: false, error: 'Мастер нууц үг буруу эсвэл vault уншигдсангүй.' });
      }
    })();
    return true;
  }

  if (message?.type === 'portal72-lock') {
    lockRequested = true;
    void (async () => {
      try {
        await chrome.storage.session.remove(SESSION_KEY);
        await clearRememberedPassphrase();
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : 'Vault түгжигдсэнгүй.',
        });
      }
    })();
    return true;
  }

  if (message?.type === 'portal72-remember-device' && typeof message.enabled === 'boolean') {
    void (async () => {
      try {
        if (message.enabled) {
          if (typeof message.passphrase !== 'string') throw new Error('Мастер нууц үг шаардлагатай.');
          await setRememberedPassphrase(message.passphrase);
        } else {
          await clearRememberedPassphrase();
        }
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : 'Төхөөрөмжид санах тохиргоо хадгалагдсангүй.',
        });
      }
    })();
    return true;
  }

  if (message?.type === 'portal72-status') {
    void (async () => {
      let vault = null;
      let rememberedPassphrase = null;
      try {
        const [vaultData, rememberData] = await Promise.all([
          chrome.storage.local.get(VAULT_KEY),
          chrome.storage.local.get(REMEMBERED_PASSPHRASE_KEY),
        ]);
        vault = vaultData[VAULT_KEY];
        rememberedPassphrase = rememberData[REMEMBERED_PASSPHRASE_KEY];
        const passphrase = await getActivePassphrase();
        sendResponse({
          hasVault: Boolean(vault),
          unlocked: Boolean(passphrase),
          rememberEnabled: Boolean(rememberedPassphrase),
        });
      } catch (error) {
        sendResponse({
          hasVault: Boolean(vault),
          unlocked: false,
          rememberEnabled: Boolean(rememberedPassphrase),
          error: error instanceof Error ? error.message : 'Vault-ийн төлөв уншигдсангүй.',
        });
      }
    })();
    return true;
  }

  if (message?.type === 'portal72-authorize-submit') {
    void (async () => {
      if (!sender.url || !credentialSlotForUrl(sender.url)) {
        sendResponse({ ok: false, error: 'Энэ сайт зөвшөөрөгдсөн жагсаалтад байхгүй.' });
        return;
      }
      try {
        const passphrase = await getActivePassphrase();
        const authorized = Boolean(passphrase) && !lockRequested;
        sendResponse({ ok: authorized, locked: !authorized });
      } catch (error) {
        sendResponse({
          ok: false,
          locked: true,
          error: error instanceof Error ? error.message : 'Vault нээлттэй эсэхийг шалгаж чадсангүй.',
        });
      }
    })();
    return true;
  }

  if (message?.type === 'portal72-get-credential') {
    void (async () => {
      if (!sender.url) {
        sendResponse({ ok: false, error: 'Нэвтрэх хуудасны мэдээлэл олдсонгүй.' });
        return;
      }
      const slot = credentialSlotForUrl(sender.url);
      if (!slot) {
        sendResponse({ ok: false, error: 'Энэ сайт зөвшөөрөгдсөн жагсаалтад байхгүй.' });
        return;
      }
      try {
        const passphrase = await getActivePassphrase();
        if (!passphrase) {
          sendResponse({ ok: false, locked: true });
          return;
        }
        const { [VAULT_KEY]: vault } = await chrome.storage.local.get(VAULT_KEY);
        if (!vault) {
          sendResponse({ ok: false, locked: true, error: 'Vault олдсонгүй.' });
          return;
        }
        const records = normalizeCredentialRecords(await decryptVault(passphrase, vault));
        sendResponse({ ok: true, credential: records[slot] ?? null });
      } catch (error) {
        await chrome.storage.session.remove(SESSION_KEY);
        sendResponse({
          ok: false,
          locked: true,
          error: error instanceof Error ? error.message : 'Vault автоматаар нээгдсэнгүй.',
        });
      }
    })();
    return true;
  }
});
