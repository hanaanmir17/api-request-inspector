const test = require('node:test');
const assert = require('node:assert/strict');
const Storage = require('../js/storage.js');

/**
 * A minimal mock of the browser's localStorage, used so the storage.js
 * load/save wrappers can be exercised under plain Node without a DOM.
 */
function createMockLocalStorage() {
  let data = Object.create(null);
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
    clear() {
      data = Object.create(null);
    }
  };
}

/* --------------------------- load/save wrappers (mock localStorage) -------------------------- */

test('loadHistory returns an empty array when nothing has been saved yet', () => {
  const mockStorage = createMockLocalStorage();
  assert.deepEqual(Storage.loadHistory(mockStorage), []);
});

test('saveHistoryList persists data that loadHistory can read back via a mock localStorage', () => {
  const mockStorage = createMockLocalStorage();
  const history = [{ id: '1', method: 'GET', url: 'https://x.test' }];
  Storage.saveHistoryList(history, mockStorage);
  assert.deepEqual(Storage.loadHistory(mockStorage), history);
});

test('loadCollections returns an empty array when storage holds malformed JSON', () => {
  const mockStorage = createMockLocalStorage();
  mockStorage.setItem(Storage.COLLECTIONS_KEY, 'not json{{{');
  assert.deepEqual(Storage.loadCollections(mockStorage), []);
});

/* ------------------------------- pure history transforms ------------------------------- */

test('addToHistory prepends a new entry so the most recent request is first', () => {
  const history = [{ id: 'old', url: 'https://old.test' }];
  const next = Storage.addToHistory(history, { url: 'https://new.test' });
  assert.equal(next.length, 2);
  assert.equal(next[0].url, 'https://new.test');
  assert.equal(typeof next[0].id, 'string');
});

test('addToHistory caps the list at maxItems, dropping the oldest entries', () => {
  const history = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const next = Storage.addToHistory(history, { id: 'new' }, 3);
  assert.equal(next.length, 3);
  assert.deepEqual(next.map((e) => e.id), ['new', 'a', 'b']);
});

test('removeFromHistory removes only the matching entry by id', () => {
  const history = [{ id: '1' }, { id: '2' }, { id: '3' }];
  const next = Storage.removeFromHistory(history, '2');
  assert.deepEqual(next.map((e) => e.id), ['1', '3']);
});

test('clearHistoryList always returns a fresh empty array', () => {
  assert.deepEqual(Storage.clearHistoryList(), []);
});

/* ------------------------------- pure collection CRUD ------------------------------- */

test('createCollection adds a new empty collection with a generated id', () => {
  const collections = Storage.createCollection([], 'My Collection');
  assert.equal(collections.length, 1);
  assert.equal(collections[0].name, 'My Collection');
  assert.deepEqual(collections[0].requests, []);
  assert.equal(typeof collections[0].id, 'string');
});

test('deleteCollection removes a collection by id and leaves others untouched', () => {
  let collections = Storage.createCollection([], 'Keep me');
  collections = Storage.createCollection(collections, 'Delete me');
  const toDelete = collections[1].id;
  const next = Storage.deleteCollection(collections, toDelete);
  assert.equal(next.length, 1);
  assert.equal(next[0].name, 'Keep me');
});

test('renameCollection updates only the targeted collection name', () => {
  let collections = Storage.createCollection([], 'Old Name');
  const id = collections[0].id;
  const next = Storage.renameCollection(collections, id, 'New Name');
  assert.equal(next[0].name, 'New Name');
  assert.equal(next[0].id, id);
});

test('addRequestToCollection appends a saved request into the right collection', () => {
  let collections = Storage.createCollection([], 'API Tests');
  const id = collections[0].id;
  const next = Storage.addRequestToCollection(collections, id, { name: 'Get todo', method: 'GET', url: 'https://x.test/1' });
  assert.equal(next[0].requests.length, 1);
  assert.equal(next[0].requests[0].name, 'Get todo');
  assert.equal(typeof next[0].requests[0].id, 'string');
});

test('removeRequestFromCollection removes only the targeted saved request', () => {
  let collections = Storage.createCollection([], 'API Tests');
  const colId = collections[0].id;
  collections = Storage.addRequestToCollection(collections, colId, { id: 'req-1', name: 'A' });
  collections = Storage.addRequestToCollection(collections, colId, { id: 'req-2', name: 'B' });
  const next = Storage.removeRequestFromCollection(collections, colId, 'req-1');
  assert.equal(next[0].requests.length, 1);
  assert.equal(next[0].requests[0].id, 'req-2');
});

test('renameRequestInCollection renames only the targeted saved request', () => {
  let collections = Storage.createCollection([], 'API Tests');
  const colId = collections[0].id;
  collections = Storage.addRequestToCollection(collections, colId, { id: 'req-1', name: 'Old' });
  const next = Storage.renameRequestInCollection(collections, colId, 'req-1', 'Renamed');
  assert.equal(next[0].requests[0].name, 'Renamed');
});

test('collection CRUD round-trips correctly through save/load with a mock localStorage', () => {
  const mockStorage = createMockLocalStorage();
  let collections = Storage.createCollection([], 'Smoke Tests');
  const colId = collections[0].id;
  collections = Storage.addRequestToCollection(collections, colId, { name: 'Ping', method: 'GET', url: 'https://x.test' });
  Storage.saveCollectionsList(collections, mockStorage);

  const reloaded = Storage.loadCollections(mockStorage);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].requests[0].name, 'Ping');
});

/* ------------------------------- pure environment CRUD ------------------------------- */

test('createEnvironment adds a new environment with an empty variable list', () => {
  const environments = Storage.createEnvironment([], 'Staging');
  assert.equal(environments.length, 1);
  assert.equal(environments[0].name, 'Staging');
  assert.deepEqual(environments[0].variables, []);
});

test('deleteEnvironment removes only the targeted environment', () => {
  let environments = Storage.createEnvironment([], 'Staging');
  environments = Storage.createEnvironment(environments, 'Production');
  const idToDelete = environments[0].id;
  const next = Storage.deleteEnvironment(environments, idToDelete);
  assert.equal(next.length, 1);
  assert.equal(next[0].name, 'Production');
});

test('renameEnvironment updates only the targeted environment name', () => {
  let environments = Storage.createEnvironment([], 'Staging');
  const id = environments[0].id;
  const next = Storage.renameEnvironment(environments, id, 'QA');
  assert.equal(next[0].name, 'QA');
});

test('setVariableInEnvironment adds a new variable when the key does not exist yet', () => {
  let environments = Storage.createEnvironment([], 'Staging');
  const id = environments[0].id;
  const next = Storage.setVariableInEnvironment(environments, id, 'base_url', 'https://staging.test');
  assert.deepEqual(next[0].variables, [{ key: 'base_url', value: 'https://staging.test', enabled: true }]);
});

test('setVariableInEnvironment updates the value of an existing variable in place', () => {
  let environments = Storage.createEnvironment([], 'Staging');
  const id = environments[0].id;
  environments = Storage.setVariableInEnvironment(environments, id, 'token', 'old-token');
  const next = Storage.setVariableInEnvironment(environments, id, 'token', 'new-token');
  assert.equal(next[0].variables.length, 1);
  assert.equal(next[0].variables[0].value, 'new-token');
});

test('removeVariableFromEnvironment removes only the targeted variable', () => {
  let environments = Storage.createEnvironment([], 'Staging');
  const id = environments[0].id;
  environments = Storage.setVariableInEnvironment(environments, id, 'a', '1');
  environments = Storage.setVariableInEnvironment(environments, id, 'b', '2');
  const next = Storage.removeVariableFromEnvironment(environments, id, 'a');
  assert.deepEqual(next[0].variables.map((v) => v.key), ['b']);
});

test('findEnvironment returns null when no environment matches the id', () => {
  const environments = Storage.createEnvironment([], 'Staging');
  assert.equal(Storage.findEnvironment(environments, 'nonexistent'), null);
});

test('generateId produces unique, non-empty string ids', () => {
  const a = Storage.generateId();
  const b = Storage.generateId();
  assert.equal(typeof a, 'string');
  assert.ok(a.length > 0);
  assert.notEqual(a, b);
});
