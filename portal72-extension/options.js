import { decryptVault, encryptVault, normalizeCredentialRecords } from './vault.js';

const VAULT_KEY = 'portal72EncryptedVault';
const slots = ['moes', 'medle', 'esis'];
let activePassphrase = '';
const rememberDevice = document.querySelector('#remember-device');

function readRecords() {
  return Object.fromEntries(slots.flatMap((slot) => [
    [`${slot}_id`, document.querySelector(`#${slot}-username`).value.trim()],
    [`${slot}_pass`, document.querySelector(`#${slot}-password`).value],
  ]));
}

function displayRecords(records) {
  const credentials = normalizeCredentialRecords(records);
  for (const slot of slots) {
    document.querySelector(`#${slot}-username`).value = credentials[slot].username;
    document.querySelector(`#${slot}-password`).value = credentials[slot].password;
  }
}

async function unlockWith(passphrase) {
  const { [VAULT_KEY]: vault } = await chrome.storage.local.get(VAULT_KEY);
  if (!vault) throw new Error('Vault олдсонгүй. Шинэ vault үүсгэнэ үү.');
  const records = normalizeCredentialRecords(await decryptVault(passphrase, vault));
  const response = await chrome.runtime.sendMessage({ type: 'portal72-unlock', passphrase });
  if (!response.ok) throw new Error(response.error ?? 'Vault нээгдсэнгүй.');
  activePassphrase = passphrase;
  displayRecords(records);
  document.querySelector('#credentials-form').hidden = false;
  document.querySelector('#master-password').value = '';
  const status = await chrome.runtime.sendMessage({ type: 'portal72-status' });
  rememberDevice.checked = Boolean(status.rememberEnabled);
  document.querySelector('#status').textContent = status.error
    ?? 'Vault нээгдлээ. Мэдээллээ засаж хадгалж болно.';
}

document.querySelector('#vault-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const passphrase = document.querySelector('#master-password').value;
  try {
    await unlockWith(passphrase);
  } catch (error) {
    document.querySelector('#status').textContent = error instanceof Error ? error.message : 'Vault нээгдсэнгүй.';
  }
});

document.querySelector('#create-button').addEventListener('click', async () => {
  const passphrase = document.querySelector('#master-password').value;
  if (passphrase.length < 12) {
    document.querySelector('#status').textContent = 'Мастер нууц үг 12-аас доошгүй тэмдэгт байна.';
    return;
  }
  const { [VAULT_KEY]: existingVault } = await chrome.storage.local.get(VAULT_KEY);
  if (existingVault && !window.confirm('Одоогийн vault-ийг устгаж шинээр үүсгэх үү? Хуучин нууц үг сэргээгдэхгүй.')) return;
  activePassphrase = passphrase;
  rememberDevice.checked = false;
  displayRecords({ moes_id: '', moes_pass: '', medle_id: '', medle_pass: '', esis_id: '', esis_pass: '' });
  document.querySelector('#credentials-form').hidden = false;
  document.querySelector('#status').textContent = 'Шинэ vault бэлэн. Бүртгэлүүдээ оруулаад шифрлэж хадгална уу.';
});

document.querySelector('#credentials-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!activePassphrase) {
    document.querySelector('#status').textContent = 'Эхлээд vault-аа нээнэ үү.';
    return;
  }
  try {
    const encryptedVault = await encryptVault(activePassphrase, readRecords());
    await chrome.storage.local.set({ [VAULT_KEY]: encryptedVault });
    const unlockResponse = await chrome.runtime.sendMessage({ type: 'portal72-unlock', passphrase: activePassphrase });
    if (!unlockResponse.ok) throw new Error(unlockResponse.error ?? 'Vault нээгдсэнгүй.');
    const rememberResponse = await chrome.runtime.sendMessage({
      type: 'portal72-remember-device',
      enabled: rememberDevice.checked,
      passphrase: activePassphrase,
    });
    if (!rememberResponse.ok) throw new Error(rememberResponse.error ?? 'Төхөөрөмжид санах тохиргоо хадгалагдсангүй.');
    document.querySelector('#status').textContent = rememberDevice.checked
      ? 'Шифрлэж хадгаллаа. Энэ төхөөрөмжид автоматаар нээгдэнэ.'
      : 'Шифрлэж хадгаллаа. Хөтөч дахин нээгдэхэд vault-аа гараар нээнэ.';
  } catch (error) {
    document.querySelector('#status').textContent = error instanceof Error ? error.message : 'Vault хадгалагдсангүй.';
  }
});

document.querySelector('#lock-options-button').addEventListener('click', async () => {
  activePassphrase = '';
  displayRecords({ moes_id: '', moes_pass: '', medle_id: '', medle_pass: '', esis_id: '', esis_pass: '' });
  document.querySelector('#credentials-form').hidden = true;
  document.querySelector('#master-password').value = '';
  const response = await chrome.runtime.sendMessage({ type: 'portal72-lock' });
  if (!response.ok) {
    document.querySelector('#status').textContent = response.error ?? 'Vault түгжигдсэнгүй.';
    return;
  }
  rememberDevice.checked = false;
  document.querySelector('#status').textContent = 'Vault түгжлээ. Автоматаар нээх тохиргоог цуцаллаа.';
});
