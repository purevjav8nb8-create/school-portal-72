const status = document.querySelector('#status');
const message = document.querySelector('#message');
const rememberStatus = document.querySelector('#remember-status');
const unlockForm = document.querySelector('#unlock-form');
const lockButton = document.querySelector('#lock-button');

async function refreshStatus() {
  try {
    const result = await chrome.runtime.sendMessage({ type: 'portal72-status' });
    if (!result.hasVault) {
      status.textContent = 'Эхлээд нууц vault үүсгэнэ үү.';
      unlockForm.hidden = true;
      lockButton.hidden = true;
      rememberStatus.hidden = true;
      return;
    }
    status.textContent = result.error ?? (result.unlocked
      ? 'Vault нээлттэй. Зөвшөөрөгдсөн хуудсуудад автоматаар нэвтэрнэ.'
      : 'Автоматаар нэвтрэхийн тулд vault-аа нээнэ үү.');
    unlockForm.hidden = result.unlocked;
    lockButton.hidden = !result.unlocked;
    rememberStatus.hidden = !result.rememberEnabled;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Vault-ийн төлөв уншигдсангүй.';
    unlockForm.hidden = true;
    lockButton.hidden = true;
    rememberStatus.hidden = true;
  }
}

unlockForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.textContent = '';
  const response = await chrome.runtime.sendMessage({
    type: 'portal72-unlock',
    passphrase: document.querySelector('#passphrase').value,
  });
  if (!response.ok) {
    message.textContent = response.error;
    return;
  }
  document.querySelector('#passphrase').value = '';
  await refreshStatus();
});

lockButton.addEventListener('click', async () => {
  const response = await chrome.runtime.sendMessage({ type: 'portal72-lock' });
  if (!response.ok) {
    message.textContent = response.error ?? 'Vault түгжигдсэнгүй.';
    return;
  }
  await refreshStatus();
});

document.querySelector('#options-button').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

void refreshStatus();
