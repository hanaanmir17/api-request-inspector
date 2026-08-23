const test = require('node:test');
const assert = require('node:assert/strict');
const Env = require('../js/env.js');

test('substituteVariables replaces a single known variable', () => {
  const result = Env.substituteVariables('{{base_url}}/todos/1', { base_url: 'https://api.example.com' });
  assert.equal(result, 'https://api.example.com/todos/1');
});

test('substituteVariables replaces multiple variables in one string', () => {
  const result = Env.substituteVariables(
    '{{base_url}}/users/{{userId}}?token={{token}}',
    { base_url: 'https://api.example.com', userId: '42', token: 'abc123' }
  );
  assert.equal(result, 'https://api.example.com/users/42?token=abc123');
});

test('substituteVariables leaves an undefined variable untouched (documented rule)', () => {
  const result = Env.substituteVariables('{{base_url}}/{{missing_var}}', { base_url: 'https://api.example.com' });
  assert.equal(result, 'https://api.example.com/{{missing_var}}');
});

test('substituteVariables leaves text with non-variable braces alone', () => {
  const result = Env.substituteVariables('a {single} brace and {{}} empty braces stay put', { single: 'x' });
  assert.equal(result, 'a {single} brace and {{}} empty braces stay put');
});

test('substituteVariables handles whitespace inside braces', () => {
  const result = Env.substituteVariables('{{ base_url }}/ping', { base_url: 'https://x.test' });
  assert.equal(result, 'https://x.test/ping');
});

test('substituteVariables returns non-string input unchanged', () => {
  assert.equal(Env.substituteVariables(null, {}), null);
  assert.equal(Env.substituteVariables(undefined, {}), undefined);
  assert.equal(Env.substituteVariables(42, {}), 42);
});

test('substituteVariables treats an empty variables map as "nothing resolves"', () => {
  const result = Env.substituteVariables('{{a}}-{{b}}', {});
  assert.equal(result, '{{a}}-{{b}}');
});

test('substituteDeep substitutes inside a plain object of strings (e.g. headers)', () => {
  const result = Env.substituteDeep(
    { Authorization: 'Bearer {{token}}', 'X-Env': '{{env_name}}' },
    { token: 'secret', env_name: 'staging' }
  );
  assert.deepEqual(result, { Authorization: 'Bearer secret', 'X-Env': 'staging' });
});

test('substituteDeep substitutes inside arrays and nested objects', () => {
  const result = Env.substituteDeep(
    { list: ['{{a}}', { nested: '{{b}}' }] },
    { a: '1', b: '2' }
  );
  assert.deepEqual(result, { list: ['1', { nested: '2' }] });
});

test('substituteDeep passes through non-string leaf values unchanged', () => {
  const result = Env.substituteDeep({ count: 5, active: true, note: null }, {});
  assert.deepEqual(result, { count: 5, active: true, note: null });
});

test('extractVariableNames finds all unique variable names in a string', () => {
  const names = Env.extractVariableNames('{{base_url}}/{{id}}?t={{token}}&again={{id}}');
  assert.deepEqual(names, ['base_url', 'id', 'token']);
});

test('extractVariableNames returns an empty array when there are no variables', () => {
  assert.deepEqual(Env.extractVariableNames('https://example.com/plain/path'), []);
});

test('environmentRowsToMap builds a lookup object, skipping disabled and blank-key rows', () => {
  const map = Env.environmentRowsToMap([
    { key: 'base_url', value: 'https://api.test', enabled: true },
    { key: 'disabled_var', value: 'nope', enabled: false },
    { key: '   ', value: 'ignored', enabled: true },
    { key: 'token', value: 'xyz' }
  ]);
  assert.deepEqual(map, { base_url: 'https://api.test', token: 'xyz' });
});
