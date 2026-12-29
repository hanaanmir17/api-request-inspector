const test = require('node:test');
const assert = require('node:assert/strict');
const Format = require('../js/format.js');

test('isValidJSON returns true for valid JSON', () => {
  assert.equal(Format.isValidJSON('{"a":1}'), true);
  assert.equal(Format.isValidJSON('[1,2,3]'), true);
  assert.equal(Format.isValidJSON('"just a string"'), true);
});

test('isValidJSON returns false for invalid JSON and blank input', () => {
  assert.equal(Format.isValidJSON('{a:1}'), false);
  assert.equal(Format.isValidJSON(''), false);
  assert.equal(Format.isValidJSON('   '), false);
  assert.equal(Format.isValidJSON(undefined), false);
});

test('prettyPrintJSON indents valid JSON with the requested width', () => {
  const pretty = Format.prettyPrintJSON('{"a":1,"b":[1,2]}', 2);
  assert.equal(pretty, '{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n}');
});

test('prettyPrintJSON throws on invalid JSON', () => {
  assert.throws(() => Format.prettyPrintJSON('{not valid}'));
});

test('tryPrettyPrintJSON never throws and reports ok:false with an error message on bad input', () => {
  const result = Format.tryPrettyPrintJSON('{oops}');
  assert.equal(result.ok, false);
  assert.equal(typeof result.error, 'string');
  assert.equal(result.value, '{oops}');
});

test('tryPrettyPrintJSON reports ok:true with formatted output on good input', () => {
  const result = Format.tryPrettyPrintJSON('{"x":1}');
  assert.equal(result.ok, true);
  assert.equal(result.error, null);
  assert.equal(result.value, '{\n  "x": 1\n}');
});

test('kvArrayToObject converts enabled rows into a plain object', () => {
  const obj = Format.kvArrayToObject([
    { key: 'Content-Type', value: 'application/json', enabled: true },
    { key: 'Accept', value: 'application/json' }
  ]);
  assert.deepEqual(obj, { 'Content-Type': 'application/json', Accept: 'application/json' });
});

test('kvArrayToObject skips disabled rows and rows with a blank key', () => {
  const obj = Format.kvArrayToObject([
    { key: 'A', value: '1', enabled: false },
    { key: '', value: 'ignored', enabled: true },
    { key: 'B', value: '2', enabled: true }
  ]);
  assert.deepEqual(obj, { B: '2' });
});

test('kvArrayToObject handles an empty or missing array', () => {
  assert.deepEqual(Format.kvArrayToObject([]), {});
  assert.deepEqual(Format.kvArrayToObject(undefined), {});
});

test('objectToKvArray converts a plain object back into enabled kv rows', () => {
  const rows = Format.objectToKvArray({ foo: 'bar', baz: 'qux' });
  assert.deepEqual(rows, [
    { key: 'foo', value: 'bar', enabled: true },
    { key: 'baz', value: 'qux', enabled: true }
  ]);
});

test('objectToKvArray round-trips through kvArrayToObject', () => {
  const original = { one: '1', two: '2' };
  const rows = Format.objectToKvArray(original);
  const back = Format.kvArrayToObject(rows);
  assert.deepEqual(back, original);
});

test('buildQueryString encodes keys and values and joins with &', () => {
  const qs = Format.buildQueryString({ q: 'hello world', page: '2' });
  assert.equal(qs, 'q=hello%20world&page=2');
});

test('applyQueryParams appends params to a URL with no existing query string', () => {
  const url = Format.applyQueryParams('https://api.test/items', { id: '5' });
  assert.equal(url, 'https://api.test/items?id=5');
});

test('applyQueryParams appends params to a URL that already has a query string', () => {
  const url = Format.applyQueryParams('https://api.test/items?sort=asc', { id: '5' });
  assert.equal(url, 'https://api.test/items?sort=asc&id=5');
});

test('applyQueryParams replaces a param that is already in the URL', () => {
  const url = Format.applyQueryParams('https://api.test/items?page=1&sort=asc&page=2#top', { page: '3' });
  assert.equal(url, 'https://api.test/items?sort=asc&page=3#top');
});

test('applyQueryParams matches encoded names and leaves other params as written', () => {
  const url = Format.applyQueryParams('https://api.test/items?first%20name=a&q=x%2By&flag&bad=%E0%A4%A', { 'first name': 'b' });
  assert.equal(url, 'https://api.test/items?q=x%2By&flag&bad=%E0%A4%A&first%20name=b');
});

test('applyQueryParams returns the original URL unchanged when there are no params', () => {
  assert.equal(Format.applyQueryParams('https://api.test/items', {}), 'https://api.test/items');
});

test('getStatusClass maps status codes to the correct class bucket', () => {
  assert.equal(Format.getStatusClass(200), '2xx');
  assert.equal(Format.getStatusClass(201), '2xx');
  assert.equal(Format.getStatusClass(301), '3xx');
  assert.equal(Format.getStatusClass(404), '4xx');
  assert.equal(Format.getStatusClass(500), '5xx');
  assert.equal(Format.getStatusClass(503), '5xx');
});

test('getStatusClass returns "other" for out-of-range or non-numeric input', () => {
  assert.equal(Format.getStatusClass(0), 'other');
  assert.equal(Format.getStatusClass(999), 'other');
  assert.equal(Format.getStatusClass(NaN), 'other');
  assert.equal(Format.getStatusClass(undefined), 'other');
});

test('getStatusColor returns a distinct color per status class', () => {
  const green = Format.getStatusColor(200);
  const blue = Format.getStatusColor(301);
  const orange = Format.getStatusColor(404);
  const red = Format.getStatusColor(500);
  const colors = new Set([green, blue, orange, red]);
  assert.equal(colors.size, 4);
});

test('formatDuration formats sub-second values in ms and larger values in seconds', () => {
  assert.equal(Format.formatDuration(950), '950 ms');
  assert.equal(Format.formatDuration(2350), '2.35 s');
});

test('escapeHtml escapes the five reserved HTML characters', () => {
  assert.equal(Format.escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});

test('syntaxHighlightJSON wraps keys and string values in span tags (HTML-escaped)', () => {
  const html = Format.syntaxHighlightJSON('{\n  "name": "Hanaan"\n}');
  assert.match(html, /<span class="tok-key">&quot;name&quot;:<\/span>/);
  assert.match(html, /<span class="tok-string">&quot;Hanaan&quot;<\/span>/);
});

test('syntaxHighlightJSON tags numbers, booleans, and null distinctly', () => {
  const html = Format.syntaxHighlightJSON('{"n": 42, "ok": true, "missing": null}');
  assert.match(html, /<span class="tok-number">42<\/span>/);
  assert.match(html, /<span class="tok-boolean">true<\/span>/);
  assert.match(html, /<span class="tok-null">null<\/span>/);
});

test('looksLikeJSON trusts an explicit JSON content-type header', () => {
  assert.equal(Format.looksLikeJSON('application/json; charset=utf-8', 'not actually json'), true);
});

test('looksLikeJSON falls back to sniffing a JSON-looking body when content-type is absent', () => {
  assert.equal(Format.looksLikeJSON('', '{"a":1}'), true);
  assert.equal(Format.looksLikeJSON('text/plain', 'plain text response'), false);
});
