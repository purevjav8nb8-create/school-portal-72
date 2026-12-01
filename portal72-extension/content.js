let credential = null;
let attempts = 0;
let usernameVerified = false;
let submitted = false;
let submitPending = false;
const filledInputs = new WeakSet();
const advancedInputs = new WeakSet();

function visibleElement(element) {
  return element instanceof HTMLElement
    && !element.matches(':disabled')
    && element.getClientRects().length > 0;
}

function visible(input) {
  return input instanceof HTMLInputElement
    && input.type !== 'hidden'
    && visibleElement(input);
}

function usernameInput(hasPasswordField) {
  const candidates = [
    document.querySelector('#identifierId'),
    document.querySelector('input[autocomplete="username"]'),
    document.querySelector('input[name="loginfmt"]'),
    document.querySelector('#i0116'),
  ];
  if (hasPasswordField) {
    candidates.push(
      document.querySelector('input[type="email"]'),
      ...document.querySelectorAll('input[type="text"]'),
    );
  }
  return candidates.find((candidate) => visible(candidate));
}

function passwordInput() {
  return [...document.querySelectorAll('input[type="password"]')].find(visible);
}

function actionButton(usernameField, passwordField) {
  const hostname = window.location.hostname.toLowerCase();
  if (hostname === 'accounts.google.com') {
    return document.querySelector(passwordField ? '#passwordNext' : '#identifierNext');
  }
  if (hostname === 'login.microsoftonline.com' || hostname === 'login.live.com') {
    return document.querySelector('#idSIButton9');
  }

  const form = passwordField?.form;
  if (!form || !usernameField || usernameField.form !== form) return null;
  const buttons = [...form.querySelectorAll('button, input[type="submit"]')].filter(visibleElement);
  return buttons.find((button) => {
    const label = button instanceof HTMLInputElement ? button.value : button.textContent ?? '';
    return /sign\s*in|log\s*in|login|нэвтрэх|орох/i.test(label);
  }) ?? buttons.find((button) => (
    button.getAttribute('type')?.toLowerCase() === 'submit'
    || (button instanceof HTMLButtonElement && !button.hasAttribute('type'))
  )) ?? null;
}

function setValue(input, value) {
  if (!input || !value || input.value || filledInputs.has(input)) return false;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  filledInputs.add(input);
  return true;
}

function stopFilling() {
  credential = null;
  window.clearInterval(timer);
  observer.disconnect();
}

async function clickWhileUnlocked(button, isStillValid, finalSubmit) {
  if (submitPending || submitted) return;
  submitPending = true;
  try {
    const response = await chrome.runtime.sendMessage({ type: 'portal72-authorize-submit' });
    submitPending = false;
    if (!response?.ok || !visibleElement(button) || !isStillValid()) {
      stopFilling();
      return;
    }
    if (finalSubmit) submitted = true;
    button.click();
    if (finalSubmit) stopFilling();
  } catch {
    submitPending = false;
    stopFilling();
  }
}

function fillCredentials() {
  if (!credential || submitted || submitPending || attempts >= 120) return;
  attempts += 1;
  const passwordField = passwordInput();
  const usernameField = usernameInput(Boolean(passwordField));
  setValue(usernameField, credential.username);
  if (usernameField?.value === credential.username) usernameVerified = true;

  if (!passwordField) {
    if (usernameVerified && usernameField && !advancedInputs.has(usernameField)) {
      const nextButton = actionButton(usernameField, null);
      if (nextButton && visibleElement(nextButton)) {
        advancedInputs.add(usernameField);
        void clickWhileUnlocked(
          nextButton,
          () => usernameField.value === credential?.username,
          false,
        );
      }
    }
    return;
  }

  setValue(passwordField, credential.password);
  if (usernameVerified && passwordField.value === credential.password) {
    const signInButton = actionButton(usernameField, passwordField);
    if (!signInButton || !visibleElement(signInButton)) return;
    void clickWhileUnlocked(
      signInButton,
      () => usernameField?.value === credential?.username && passwordField.value === credential?.password,
      true,
    );
  }
}

const observer = new MutationObserver(fillCredentials);
observer.observe(document.documentElement, { childList: true, subtree: true });

const timer = window.setInterval(() => {
  if (attempts >= 120) {
    window.clearInterval(timer);
    observer.disconnect();
    credential = null;
    return;
  }
  fillCredentials();
}, 750);

void chrome.runtime.sendMessage({ type: 'portal72-get-credential' })
  .then((response) => {
    if (!response?.ok || !response.credential) return;
    credential = response.credential;
    fillCredentials();
  })
  .catch(() => {
    window.clearInterval(timer);
    observer.disconnect();
  });
