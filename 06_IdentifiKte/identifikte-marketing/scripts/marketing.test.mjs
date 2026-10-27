import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const root = new URL('../dist/', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const pages = ['index.html', 'privacidad/index.html', 'terminos/index.html', 'cookies/index.html', 'gracias/index.html', '404.html'];

test('Six pages have unique SEO, one main/H1, and valid structured data', async () => {
  const titles = new Set();
  for (const path of pages) {
    const html = await read(path);
    const title = html.match(/<title>(.*?)<\/title>/s)?.[1];
    assert.ok(title && !titles.has(title), path + ': unique title');
    titles.add(title);
    assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1, path + ': H1');
    assert.equal((html.match(/<main(?:\s|>)/g) || []).length, 1, path + ': main');
    for (const field of ['description', 'og:title', 'og:description', 'og:image', 'twitter:card']) {
      assert.ok(html.includes('"' + field + '"'), path + ': ' + field);
    }
    assert.match(html, /rel="canonical" href="https:\/\/www\.identifikte\.app\//);
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
    assert.ok(schemas.length > 0);
    schemas.forEach(match => assert.doesNotThrow(() => JSON.parse(match[1])));
    if (path.includes('gracias') || path === '404.html') assert.match(html, /content="noindex,follow"/);
  }
});

test('Internal anchors and static assets resolve, with no duplicate IDs', async () => {
  const home = await read('index.html');
  const homeIds = new Set([...home.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  for (const path of pages) {
    const html = await read(path);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(ids.length, new Set(ids).size, path + ': duplicate IDs');
    for (const [, value] of html.matchAll(/\shref="([^"]+)"/g)) {
      if (value.startsWith('/#')) assert.ok(homeIds.has(value.slice(2)), value);
      else if (value.startsWith('#')) assert.ok(ids.includes(value.slice(1)), value);
      else if (['/', '/privacidad', '/terminos', '/cookies', '/gracias'].includes(value)) continue;
      else if (value.startsWith('/') && !value.startsWith('//')) await stat(new URL(value.slice(1), root));
    }
    for (const [, src] of html.matchAll(/\ssrc="(\/[^"]+)"/g)) await stat(new URL(src.slice(1), root));
    for (const [img] of html.matchAll(/<img\b[^>]*>/g)) assert.match(img, /\salt=/);
    assert.doesNotMatch(html, /dark-map-bg|social-card\.svg|tailwind|design-system/);
  }
});

test('FAQ schema matches every visible FAQ item', async () => {
  const html = await read('index.html');
  const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m => JSON.parse(m[1]));
  const faq = schemas.find(schema => schema['@type'] === 'FAQPage');
  const section = html.match(/<section id="faq"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section, 'FAQ section is rendered');
  assert.ok(faq, 'FAQ schema is rendered');
  const visibleItems = [...section.matchAll(/<details\b[^>]*>(.*?)<\/details>/gs)].map(match => match[1]);
  assert.ok(visibleItems.length > 0, 'FAQ has visible items');
  assert.equal(faq.mainEntity.length, visibleItems.length);
  assert.equal(new Set(faq.mainEntity.map(item => item.name)).size, faq.mainEntity.length, 'FAQ questions are unique');
  faq.mainEntity.forEach((item, index) => {
    assert.ok(visibleItems[index].includes(item.name), `visible question ${index + 1} matches schema`);
    assert.ok(visibleItems[index].includes(item.acceptedAnswer.text), `visible answer ${index + 1} matches schema`);
  });
});

test('Home hero labels the illustration and contains no invented live metrics', async () => {
  const html = await read('index.html');
  const hero = html.match(/<section class="public-hero"[\s\S]*?<\/section>/)?.[0];
  assert.ok(hero, 'public hero is rendered');
  assert.match(hero, /Escena ilustrativa/);
  for (const inventedClaim of ['EN VIVO', 'ENTRADAS HOY', '1.248', '93%', 'INCIDENCIAS']) {
    assert.ok(!hero.includes(inventedClaim), `hero excludes ${inventedClaim}`);
  }
  assert.match(hero, /href="#planes"/);
  assert.match(hero, /href="#como-funciona"/);
});

test('Home mounts the native demo contact form and privacy link', async () => {
  const html = await read('index.html');
  assert.match(html, /id="contacto"/);
  assert.match(html, /id="demo-request-form"/);
  assert.match(html, /name="consent"/);
  assert.doesNotMatch(html, /tally\.so/);
  assert.match(html, /href="\/privacidad"/);
  assert.match(html, /id="cookie-choice"/);
  assert.match(html, /data-cookie-choice="essential"/);
  assert.match(html, /data-cookie-choice="analytics"/);
  assert.doesNotMatch(html, /<script async src="https:\/\/www\.googletagmanager\.com/);
});

test('Product mockups are disclosed as conceptual examples', async () => {
  const html = await read('index.html');
  assert.ok((html.match(/class="illustration-note"/g) || []).length >= 7);
  assert.match(html, /datos de ejemplo, no de eventos reales/);
  assert.match(html, /Representación conceptual de la plataforma/);
});

test('Sitemap excludes utility pages and robots advertises it', async () => {
  const sitemap = await read('sitemap.xml');
  assert.doesNotMatch(sitemap, /gracias|404|design-system/);
  for (const part of ['https://www.identifikte.app/', '/privacidad', '/terminos', '/cookies']) assert.ok(sitemap.includes(part));
  assert.match(await read('robots.txt'), /Sitemap: https:\/\/www\.identifikte\.app\/sitemap.xml/);
});
