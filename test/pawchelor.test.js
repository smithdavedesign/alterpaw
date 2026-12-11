// The two links between alterpaw and Pawchelor (site.js): the upload form opens filled in from its address, and
// a preview links to Pawchelor with the pet's name, species and alter ego.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, generate, petForm } from './helpers.js';
import { parsePrefill, MAX_NAME_LENGTH, MAX_TRAIT_LENGTH } from '../src/input.js';
import { PAWCHELOR_URL } from '../src/site.js';

const home = async (query = '') => (await makeApp().app.request(`/${query}`)).text();
const checkedEgos = (html) => [...html.matchAll(/name="alterEgo" value="([^"]+)" required checked/g)].map((m) => m[1]);

describe('GET /?name=… (the form opened from a link)', () => {
  test('fills in the name, species, traits and alter ego', async () => {
    const html = await home('?name=Biscuit&species=cat&ego=retired-spy&traits=Steals+socks%7CJudges+everyone&utm_source=botchelor');
    assert.match(html, /<input[^>]*name="name"[^>]*value="Biscuit"/);
    assert.match(html, /<option value="cat" selected>/);
    assert.equal(html.split(' selected>').length - 1, 1, 'one species selected');
    assert.deepEqual(checkedEgos(html), ['retired-spy']);
    assert.match(html, /aria-label="Trait 1" value="Steals socks"/);
    assert.match(html, /aria-label="Trait 2" value="Judges everyone"/);
    assert.match(html, /aria-label="Trait 3" value=""/);
    assert.match(html, /class="prefill-note">Biscuit's answers are filled in/);
    assert.match(html, /<input[^>]*type="file"[^>]*name="photo"[^>]*required/, 'the photo is still asked for');
  });

  test('with no answers in the address the form is as it always was', async () => {
    const html = await home();
    assert.match(html, /<input[^>]*name="name"[^>]*value=""/);
    assert.equal(html.includes(' selected>'), false);
    assert.deepEqual(checkedEgos(html), ['crime-boss']);
    assert.equal(html.includes('prefill-note'), false);
  });

  test('a species or alter ego that is not ours is dropped', async () => {
    const html = await home('?name=Rex&species=dragon&ego=space-pirate');
    assert.equal(html.includes(' selected>'), false);
    assert.deepEqual(checkedEgos(html), ['crime-boss']);
    assert.match(html, /value="Rex"/);
  });

  test('markup in the address is escaped, never rendered', async () => {
    const html = await home(`?name=${encodeURIComponent('"><script>x</script>')}&traits=${encodeURIComponent('<b>loud</b>')}`);
    assert.equal(html.includes('<script>x</script>'), false);
    assert.equal(html.includes('<b>loud</b>'), false);
    assert.ok(html.includes('&lt;b&gt;loud&lt;/b&gt;'));
  });

  test('parsePrefill caps lengths and counts, and takes the first of a repeated value', () => {
    const got = parsePrefill({ name: ['  ' + 'n'.repeat(80), 'second'], species: 'dog', ego: 'Celebrity Chef', traits: `${'t'.repeat(90)}| b |c|d||e` });
    assert.equal(got.name, 'n'.repeat(MAX_NAME_LENGTH));
    assert.equal(got.species, 'dog');
    assert.equal(got.alterEgo, 'celebrity-chef');
    assert.deepEqual(got.traits, ['t'.repeat(MAX_TRAIT_LENGTH), 'b', 'c']);
    assert.deepEqual(parsePrefill(), { name: '', species: null, alterEgo: null, traits: [] });
  });
});

describe('GET /p/<slug> links to Pawchelor', () => {
  test('with the pet in the link, in a new tab', async () => {
    const { app } = makeApp();
    const { res, body } = await generate(app, petForm());
    assert.equal(res.status, 200, JSON.stringify(body));
    const html = await (await app.request(body.url)).text();
    const link = html.match(/<a href="([^"]+)" target="_blank" rel="noopener">Send Biscuit on a Pawchelor playdate<\/a>/);
    assert.ok(link, 'the playdate link is on the preview');
    const url = new URL(link[1].replaceAll('&amp;', '&'));
    assert.equal(url.origin + url.pathname, PAWCHELOR_URL);
    assert.equal(url.searchParams.get('name'), 'Biscuit');
    assert.ok(['dog', 'cat', 'other'].includes(url.searchParams.get('species')));
    assert.equal(url.searchParams.get('ego'), 'crime-boss');
    assert.equal(url.searchParams.get('utm_source'), 'alterpaw');
    assert.equal(html.includes('/p/' + body.slug) && url.href.includes(body.slug), false, 'the unlisted address never leaves in the link');
  });
});
