import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const htmlPath = fileURLToPath(new URL('./index.html', import.meta.url));
const html = await readFile(htmlPath, 'utf8');
const appScript = await readFile(fileURLToPath(new URL('./site.js', import.meta.url)), 'utf8');
const pagesWorkflow = await readFile(fileURLToPath(new URL('./.github/workflows/pages.yml', import.meta.url)), 'utf8');
const cases = [];

function test(name, fn) {
  cases.push({ name, fn });
  nodeTest(name, fn);
}

function getUiScript() {
  const start = appScript.indexOf('const menuButton=');
  const end = appScript.indexOf('/* ============ card tilt + glint ============ */', start);
  assert.ok(start >= 0 && end > start, 'mobile menu and appointment behavior exists');
  return appScript.slice(start, end);
}

function createUiHarness(values = {}) {
  const handlers = new Map();
  const navHandlers = new Map();
  const navClasses = new Set();
  const menuButton = {
    expanded: 'false',
    getAttribute(name) { return name === 'aria-expanded' ? this.expanded : null; },
    setAttribute(name, value) { if (name === 'aria-expanded') this.expanded = value; },
    addEventListener(name, callback) { handlers.set(`menu:${name}`, callback); },
  };
  const nav = {
    classList: {
      toggle(name, force) {
        if (force) navClasses.add(name);
        else navClasses.delete(name);
      },
      remove(name) { navClasses.delete(name); },
    },
    querySelectorAll() {
      return [{ addEventListener(name, callback) { navHandlers.set(name, callback); } }];
    },
  };
  const form = {
    addEventListener(name, callback) { handlers.set(`form:${name}`, callback); },
  };
  const opened = [];
  class FakeFormData {
    get(name) { return values[name] ?? ''; }
  }
  const context = {
    document: {
      querySelector(selector) { return selector === '.menu-toggle' ? menuButton : null; },
      getElementById(id) {
        return { 'main-nav': nav, 'appointment-form': form }[id] ?? null;
      },
    },
    FormData: FakeFormData,
    window: { open(...args) { opened.push(args); } },
    encodeURIComponent,
  };
  vm.runInNewContext(getUiScript(), context);
  return { handlers, navHandlers, navClasses, menuButton, opened };
}

test('document structure and navigation targets are valid', () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /<h1>[\s\S]*?<\/h1>/);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'HTML ids are unique');
  const idSet = new Set(ids);
  for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(idSet.has(target), `fragment #${target} resolves to an element`);
  }
});

test('site.js parses without syntax errors', () => {
  assert.doesNotThrow(() => new vm.Script(appScript));
});

test('GitHub Pages publishes the current site after tests pass', () => {
  assert.match(pagesWorkflow, /needs: test/);
  assert.match(pagesWorkflow, /node --test site\.test\.mjs/);
  assert.match(pagesWorkflow, /cp index\.html site\.js _site\//);
  assert.match(pagesWorkflow, /path: _site/);
  assert.match(pagesWorkflow, /actions\/deploy-pages@v4/);
});

test('contact calls use the displayed cabinet phone numbers', () => {
  assert.match(html, /href="tel:\+2250505620137"/);
  assert.match(html, /href="tel:\+2250777276097"/);
});

test('external links opened in a new tab cannot access the opener', () => {
  const externalTargets = [...html.matchAll(/<a\b([^>]*\btarget="_blank"[^>]*)>/g)].map((match) => match[1]);
  assert.ok(externalTargets.length > 0, 'map link is present');
  for (const attrs of externalTargets) {
    assert.match(attrs, /\brel="[^"]*noopener[^"]*"/);
    assert.match(attrs, /\brel="[^"]*noreferrer[^"]*"/);
  }
});

test('static page has a defense-in-depth content policy and no third-party script', () => {
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  assert.ok(policy, 'CSP meta policy exists');
  assert.match(policy, /default-src 'self'/);
  assert.match(policy, /script-src 'self'/);
  assert.doesNotMatch(policy, /script-src[^;]*unsafe-inline/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /base-uri 'self'/);
  assert.match(html, /<script\b[^>]*\bsrc="\.\/site\.js"[^>]*defer/);
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc="https?:\/\//i);
  assert.doesNotMatch(html, /cloudflareinsights|email-protection|__cf_email__/i);
});

test('appointment form has bounded fields and does not collect detailed health records', () => {
  const form = html.match(/<form\b[^>]*id="appointment-form"[\s\S]*?<\/form>/)?.[0];
  assert.ok(form, 'appointment form exists');
  assert.match(form, /name="name"[^>]*required/);
  assert.match(form, /name="phone"[^>]*required/);
  assert.match(form, /name="reason" required/);
  assert.doesNotMatch(form, /<textarea\b/i, 'form avoids an unrestricted free-text health field');
  assert.match(form, /Seuls votre nom, votre téléphone, le motif général et la période souhaitée/);
  assert.match(form, /Aucun rendez-vous n’est réservé avant confirmation/);
});

test('mobile menu opens and closes with accessible state updates', () => {
  const ui = createUiHarness();
  ui.handlers.get('menu:click')();
  assert.equal(ui.menuButton.expanded, 'true');
  assert.ok(ui.navClasses.has('open'));
  ui.navHandlers.get('click')();
  assert.equal(ui.menuButton.expanded, 'false');
  assert.ok(!ui.navClasses.has('open'));
});

test('appointment submission builds an encoded WhatsApp message and leaves booking confirmation to staff', () => {
  const payload = '><script>alert(1)</script>';
  const ui = createUiHarness({ name: payload, phone: '+2250102030405', reason: 'Consultation', period: 'Cette semaine' });
  let prevented = false;
  ui.handlers.get('form:submit')({ preventDefault() { prevented = true; }, currentTarget: {} });
  assert.ok(prevented, 'form does not submit to an unconfigured backend');
  assert.equal(ui.opened.length, 1);
  const [url, target, features] = ui.opened[0];
  assert.match(url, /^https:\/\/wa\.me\/2250777276097\?text=/);
  assert.equal(target, '_blank');
  assert.match(features, /noopener/);
  const message = new URL(url).searchParams.get('text');
  assert.match(message, new RegExp(payload.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(message, /Merci de me confirmer vos disponibilités/);
  assert.ok(!url.includes('<script>'), 'user-entered markup is URL encoded before leaving the page');
});

export async function runSiteTests() {
  const results = [];
  for (const { name, fn } of cases) {
    try {
      await fn();
      results.push({ name, status: 'passed' });
    } catch (error) {
      results.push({ name, status: 'failed', error: error.message });
    }
  }
  return results;
}
