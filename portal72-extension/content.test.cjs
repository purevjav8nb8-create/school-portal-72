const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const contentScript = fs.readFileSync(path.join(__dirname, 'content.js'), 'utf8');

class MockElement {
  constructor() {
    this.disabled = false;
    this.visible = true;
    this.clicks = 0;
  }

  matches(selector) {
    return selector === ':disabled' && this.disabled;
  }

  getClientRects() {
    return this.visible ? [1] : [];
  }

  click() {
    this.clicks += 1;
  }
}

class MockInput extends MockElement {
  constructor(type, form = null) {
    super();
    this.type = type;
    this.form = form;
    this._value = '';
  }

  get value() {
    return this._value;
  }

  set value(value) {
    this._value = value;
  }

  dispatchEvent() {}
}

class MockButton extends MockElement {
  constructor(label) {
    super();
    this.textContent = label;
    this.attributes = { type: 'submit' };
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  hasAttribute(name) {
    return name in this.attributes;
  }
}

class MockObserver {
  observe() {}
  disconnect() {}
}

function createPage(hostname, credential, allowSubmit = true) {
  const page = {
    selectors: {},
    textInputs: [],
    passwordInputs: [],
    documentElement: {},
    querySelector(selector) {
      return this.selectors[selector] ?? null;
    },
    querySelectorAll(selector) {
      if (selector === 'input[type="password"]') return this.passwordInputs;
      if (selector === 'input[type="text"]') return this.textInputs;
      return [];
    },
  };
  const context = {
    HTMLInputElement: MockInput,
    HTMLButtonElement: MockButton,
    HTMLElement: MockElement,
    MutationObserver: MockObserver,
    Event: class {},
    document: page,
    window: { location: { hostname }, setInterval: () => 1, clearInterval() {} },
    chrome: {
      runtime: {
        sendMessage: async (message) => message.type === 'portal72-get-credential'
          ? { ok: true, credential }
          : { ok: allowSubmit },
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(contentScript, context);
  return { page, context };
}

test('advances Google username step and submits the matching password', async () => {
  const { page, context } = createPage('accounts.google.com', {
    username: 'teacher@example.test',
    password: '123456',
  });
  const username = new MockInput('email');
  const next = new MockButton('Next');
  page.selectors['#identifierId'] = username;
  page.selectors['#identifierNext'] = next;

  await new Promise(setImmediate);
  assert.equal(username.value, 'teacher@example.test');
  assert.equal(next.clicks, 1);

  const password = new MockInput('password');
  const signIn = new MockButton('Sign in');
  page.passwordInputs = [password];
  page.selectors['#passwordNext'] = signIn;
  context.fillCredentials();

  await new Promise(setImmediate);
  assert.equal(password.value, '123456');
  assert.equal(signIn.clicks, 1);
});

test('submits a direct Mozaik login form after both fields match', async () => {
  const { page } = createPage('www.mozaweb.mn', {
    username: 'teacher',
    password: '123456',
  });
  const form = { querySelectorAll: () => [signIn] };
  const username = new MockInput('text', form);
  const password = new MockInput('password', form);
  const signIn = new MockButton('Нэвтрэх');
  page.selectors['input[autocomplete="username"]'] = username;
  page.passwordInputs = [password];

  await new Promise(setImmediate);

  assert.equal(username.value, 'teacher');
  assert.equal(password.value, '123456');
  assert.equal(signIn.clicks, 1);
});

test('does not submit a direct login form without a matching sign-in button', async () => {
  const { page } = createPage('www.mozaweb.mn', {
    username: 'teacher',
    password: '123456',
  });
  const form = { querySelectorAll: () => [] };
  const username = new MockInput('text', form);
  const password = new MockInput('password', form);
  page.selectors['input[autocomplete="username"]'] = username;
  page.passwordInputs = [password];

  await new Promise(setImmediate);

  assert.equal(username.value, 'teacher');
  assert.equal(password.value, '123456');
});

test('does not submit after the vault is locked', async () => {
  const { page } = createPage('www.mozaweb.mn', {
    username: 'teacher',
    password: '123456',
  }, false);
  const form = { querySelectorAll: () => [signIn] };
  const username = new MockInput('text', form);
  const password = new MockInput('password', form);
  const signIn = new MockButton('Нэвтрэх');
  page.selectors['input[autocomplete="username"]'] = username;
  page.passwordInputs = [password];

  await new Promise(setImmediate);

  assert.equal(username.value, 'teacher');
  assert.equal(password.value, '123456');
  assert.equal(signIn.clicks, 0);
});
