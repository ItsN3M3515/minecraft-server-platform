// The management pages without a browser, for the tests: a pretend page, a pretend host and pretend upload.
// The pretend page finds an element only while the page's HTML really contains it.
import { createManage } from '../site/public/manage.js';

const SERVER = '/api/servers/survival';

const realTimeout = setTimeout;

/** Waits until every answer that is ready has been handled, also when the test holds the clock. */
export async function settle() {
  for (let turn = 0; turn < 20; turn++) await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => realTimeout(resolve, 3));
  for (let turn = 0; turn < 20; turn++) await new Promise(resolve => setImmediate(resolve));
}

/**
 * `answers` maps "GET /players" or "/players" to a function that gives the host's answer.
 * No answer means the host is unreachable.
 */
export function openManage(t, { answers = {}, ...options } = {}) {
  const requests = [];
  const uploads = [];
  const notes = { tasks: [], worldChanges: 0 };

  replaceGlobals(t, {
    document: { activeElement: null, hidden: false, createElement: pretendCanvas },
    location: { hash: '' },
    fetch: (address, request) => pretendFetch(address, request, answers, requests),
    XMLHttpRequest: pretendUploads(uploads),
  });

  const container = pretendElement();
  const manage = createManage({
    token: () => 'owner-token',
    example: false,
    online: () => [],
    link: name => `#/${name}`,
    onTask: active => notes.tasks.push(active),
    onWorlds: () => { notes.worldChanges++; },
    ...options,
  });
  t.after(() => manage.leave());

  async function send(type, target, more = {}) {
    container.send(type, { target, preventDefault() {}, ...more });
    await settle();
  }

  return {
    manage,
    requests,
    uploads,
    notes,
    container,
    html: () => container.innerHTML,
    find: selector => container.querySelector(selector),
    sent: () => requests.filter(request => request.method === 'POST').map(({ path, body }) => ({ path, body })),
    async open(name) {
      manage.mount(name, container);
      await settle();
    },
    // An armed button already had its first click and waits for the second.
    click: (dataset, { isArmed = false } = {}) => send('click', { closest: () => pretendButton(dataset, isArmed) }),
    async submit(form, values = {}, dataset = {}) {
      for (const [id, value] of Object.entries(values)) {
        Object.assign(container.querySelector(`#${id}`), typeof value === 'boolean' ? { checked: value } : { value });
      }
      await send('submit', { id: form, dataset });
    },
    async type(id, value, dataset = {}) {
      const field = container.querySelector(`#${id}`);
      Object.assign(field, { id, value, dataset, selectionStart: value.length, selectionEnd: value.length });
      await send('input', field);
      return field;
    },
    press: (id, key, more = {}) => send('keydown', container.querySelector(`#${id}`), { key, ...more }),
    choose: (id, file) => send('change', { id, type: 'file', files: [file], value: file.name }),
  };
}

function replaceGlobals(t, replacements) {
  for (const [name, value] of Object.entries(replacements)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
}

async function pretendFetch(address, request = {}, answers, requests) {
  const path = address.replace(SERVER, '');
  const method = request.method || 'GET';
  requests.push({ method, path, headers: request.headers, body: request.body && JSON.parse(request.body) });

  const answer = answers[`${method} ${path}`]
    || answers[`${method} ${path.split('?')[0]}`]
    || (method === 'GET' && answers[path.split('?')[0]]);
  const value = answer && answer();
  if (!value) throw new Error('no answer');

  const { status = 200, body = value } = value.status && value.body ? value : {};
  return { ok: status < 400, status, json: async () => body, headers: { get: () => null } };
}

function pretendUploads(uploads) {
  return class {
    upload = {};
    headers = {};

    open(method, address) {
      Object.assign(this, { method, address });
    }

    setRequestHeader(name, value) {
      this.headers[name] = value;
    }

    send(file) {
      this.file = file;
      uploads.push(this);
    }

    async progress(loaded) {
      this.upload.onprogress({ loaded });
      await settle();
    }

    async answer(text, status = 200) {
      Object.assign(this, { responseText: typeof text === 'string' ? text : JSON.stringify(text), status });
      this.onload();
      await settle();
    }

    async fail() {
      this.onerror();
      await settle();
    }
  };
}

function pretendCanvas() {
  return {
    getContext: () => ({ drawImage() {} }),
    toBlob: done => done(new Blob(['x'], { type: 'image/png' })),
    toDataURL: () => 'data:preview',
  };
}

function pretendButton(dataset, isArmed) {
  const classes = new Set(isArmed ? ['armed'] : []);
  return {
    disabled: false,
    dataset,
    textContent: '',
    classList: { add: name => classes.add(name), contains: name => classes.has(name) },
  };
}

function pretendElement() {
  const listeners = {};
  let html = '';
  let found = new Map();

  // The parts replaced on their own never hold another element of their own kind.
  function replacePart(tag, replacement) {
    const start = html.indexOf(tag);
    const closing = `</${/^<(\w+)/.exec(tag)[1]}>`;
    const end = html.indexOf(closing, start) + closing.length;
    html = html.slice(0, start) + replacement + html.slice(end);
    found = new Map();
  }

  return {
    isConnected: true,
    get innerHTML() { return html; },
    set innerHTML(value) {
      html = value;
      found = new Map();
    },
    addEventListener: (type, listener) => { listeners[type] = listener; },
    removeEventListener: type => { delete listeners[type]; },
    send: (type, event) => listeners[type]?.(event),
    querySelector(selector) {
      if (!found.has(selector)) {
        const tag = tagFor(selector, html);
        found.set(selector, tag === null ? null : pretendPart(tag, replacePart));
      }
      return found.get(selector);
    },
  };
}

// The opening tag a simple selector would find: "#id", "[name=value]", ".one" or ".one .two".
function tagFor(selector, html) {
  const last = selector.split(' ').at(-1);
  const attribute = /^\[([\w-]+)="?([^"\]]*)"?\]$/.exec(last);
  let wanted;
  if (last.startsWith('#')) wanted = `id="${last.slice(1)}"`;
  else if (attribute) wanted = `${attribute[1]}="${attribute[2]}"`;
  else wanted = `(?:class="(?:[^"]* )?${last.split('[')[0].slice(1)}(?: [^"]*)?")`;
  return new RegExp(`<[^>]*${wanted}[^>]*>`).exec(html)?.[0] ?? null;
}

function pretendPart(tag, replacePart) {
  const classes = new Set(/class="([^"]*)"/.exec(tag)?.[1].split(' '));
  return {
    value: /value="([^"]*)"/.exec(tag)?.[1] ?? '',
    checked: false,
    disabled: /\sdisabled/.test(tag),
    hidden: /\shidden/.test(tag),
    dataset: {},
    innerHTML: '',
    set outerHTML(replacement) { replacePart(tag, replacement); },
    textContent: '',
    attributes: {},
    children: [],
    added: '',
    scrollLeft: 0,
    scrollTop: 0,
    scrollHeight: 0,
    clientHeight: 0,
    classList: {
      contains: name => classes.has(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
    },
    setAttribute(name, value) { this.attributes[name] = value; },
    insertAdjacentHTML(place, text) { this.added += text; },
    setSelectionRange(start, end) { Object.assign(this, { selectionStart: start, selectionEnd: end }); },
    querySelector: () => null,
    closest: () => null,
    focus() {},
    select() {},
  };
}
