/**
 * storage.js — localStorage-backed persistence for history, collections,
 * and environments.
 *
 * Design: every function that actually touches storage takes the storage
 * engine as an explicit last argument (defaulting to the global
 * `localStorage` when available). Every CRUD *transformation* (add/remove/
 * rename an item) is a separate pure function that takes and returns plain
 * data (arrays/objects) with no storage access at all, so it can be unit
 * tested with plain arrays — no mocking required. The load/save wrappers
 * are thin and can be tested with a simple mock object implementing
 * getItem/setItem/removeItem (the same shape as the browser's
 * localStorage), which is what the test suite does when running under
 * Node.
 */

var HISTORY_KEY = 'ari_history_v1';
var COLLECTIONS_KEY = 'ari_collections_v1';
var ENVIRONMENTS_KEY = 'ari_environments_v1';
var ACTIVE_ENV_KEY = 'ari_active_environment_v1';
var MAX_HISTORY_ITEMS = 100;

function getDefaultStorage() {
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

function readJSON(storage, key, fallback) {
  var engine = storage || getDefaultStorage();
  if (!engine) return fallback;
  var raw = engine.getItem(key);
  if (raw === null || raw === undefined) return fallback;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

function writeJSON(storage, key, value) {
  var engine = storage || getDefaultStorage();
  if (!engine) return;
  engine.setItem(key, JSON.stringify(value));
}

/**
 * Generate a reasonably unique id (not cryptographically strong, fine for
 * client-side localStorage records).
 * @returns {string}
 */
function generateId() {
  return Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
}

/* ---------------------------- History ---------------------------- */

function loadHistory(storage) {
  return readJSON(storage, HISTORY_KEY, []);
}

function saveHistoryList(history, storage) {
  writeJSON(storage, HISTORY_KEY, history);
}

/**
 * Pure: prepend a new history entry, capping the list length.
 * @param {Array} history
 * @param {Object} entry
 * @param {number} [maxItems]
 * @returns {Array} new history array
 */
function addToHistory(history, entry, maxItems) {
  var cap = typeof maxItems === 'number' ? maxItems : MAX_HISTORY_ITEMS;
  var withId = entry.id ? entry : Object.assign({ id: generateId() }, entry);
  var next = [withId].concat(history || []);
  if (next.length > cap) next = next.slice(0, cap);
  return next;
}

/**
 * Pure: remove one entry from history by id.
 */
function removeFromHistory(history, entryId) {
  return (history || []).filter(function (item) {
    return item.id !== entryId;
  });
}

/**
 * Pure: empty the history list.
 */
function clearHistoryList() {
  return [];
}

/* -------------------------- Collections -------------------------- */

function loadCollections(storage) {
  return readJSON(storage, COLLECTIONS_KEY, []);
}

function saveCollectionsList(collections, storage) {
  writeJSON(storage, COLLECTIONS_KEY, collections);
}

/**
 * Pure: create a new, empty collection and append it.
 * @param {Array} collections
 * @param {string} name
 * @returns {Array} new collections array
 */
function createCollection(collections, name) {
  var collection = { id: generateId(), name: name, requests: [] };
  return (collections || []).concat([collection]);
}

/**
 * Pure: delete a collection by id.
 */
function deleteCollection(collections, collectionId) {
  return (collections || []).filter(function (c) {
    return c.id !== collectionId;
  });
}

/**
 * Pure: rename a collection by id.
 */
function renameCollection(collections, collectionId, newName) {
  return (collections || []).map(function (c) {
    if (c.id !== collectionId) return c;
    return Object.assign({}, c, { name: newName });
  });
}

/**
 * Pure: append a saved request into a collection.
 * @param {Array} collections
 * @param {string} collectionId
 * @param {Object} request - should include a name and the request fields
 * @returns {Array} new collections array
 */
function addRequestToCollection(collections, collectionId, request) {
  var withId = request.id ? request : Object.assign({ id: generateId() }, request);
  return (collections || []).map(function (c) {
    if (c.id !== collectionId) return c;
    return Object.assign({}, c, { requests: (c.requests || []).concat([withId]) });
  });
}

/**
 * Pure: remove a saved request from a collection by id.
 */
function removeRequestFromCollection(collections, collectionId, requestId) {
  return (collections || []).map(function (c) {
    if (c.id !== collectionId) return c;
    return Object.assign({}, c, {
      requests: (c.requests || []).filter(function (r) {
        return r.id !== requestId;
      })
    });
  });
}

/**
 * Pure: rename a saved request within a collection.
 */
function renameRequestInCollection(collections, collectionId, requestId, newName) {
  return (collections || []).map(function (c) {
    if (c.id !== collectionId) return c;
    return Object.assign({}, c, {
      requests: (c.requests || []).map(function (r) {
        if (r.id !== requestId) return r;
        return Object.assign({}, r, { name: newName });
      })
    });
  });
}

/* ------------------------- Environments ---------------------------- */

function loadEnvironments(storage) {
  return readJSON(storage, ENVIRONMENTS_KEY, []);
}

function saveEnvironmentsList(environments, storage) {
  writeJSON(storage, ENVIRONMENTS_KEY, environments);
}

function loadActiveEnvironmentId(storage) {
  return readJSON(storage, ACTIVE_ENV_KEY, null);
}

function saveActiveEnvironmentId(environmentId, storage) {
  writeJSON(storage, ACTIVE_ENV_KEY, environmentId);
}

/**
 * Pure: create a new environment with an empty variable list.
 */
function createEnvironment(environments, name) {
  var env = { id: generateId(), name: name, variables: [] };
  return (environments || []).concat([env]);
}

/**
 * Pure: delete an environment by id.
 */
function deleteEnvironment(environments, envId) {
  return (environments || []).filter(function (e) {
    return e.id !== envId;
  });
}

/**
 * Pure: rename an environment by id.
 */
function renameEnvironment(environments, envId, newName) {
  return (environments || []).map(function (e) {
    if (e.id !== envId) return e;
    return Object.assign({}, e, { name: newName });
  });
}

/**
 * Pure: set (add or update) a variable inside an environment's variable
 * list, which is an array of {key, value, enabled} rows.
 */
function setVariableInEnvironment(environments, envId, key, value) {
  return (environments || []).map(function (e) {
    if (e.id !== envId) return e;
    var vars = e.variables || [];
    var found = false;
    var nextVars = vars.map(function (row) {
      if (row.key === key) {
        found = true;
        return Object.assign({}, row, { value: value });
      }
      return row;
    });
    if (!found) {
      nextVars = nextVars.concat([{ key: key, value: value, enabled: true }]);
    }
    return Object.assign({}, e, { variables: nextVars });
  });
}

/**
 * Pure: remove a variable from an environment's variable list.
 */
function removeVariableFromEnvironment(environments, envId, key) {
  return (environments || []).map(function (e) {
    if (e.id !== envId) return e;
    return Object.assign({}, e, {
      variables: (e.variables || []).filter(function (row) {
        return row.key !== key;
      })
    });
  });
}

/**
 * Find an environment by id and return it (or null).
 */
function findEnvironment(environments, envId) {
  return (environments || []).filter(function (e) {
    return e.id === envId;
  })[0] || null;
}

var storageModule = {
  HISTORY_KEY: HISTORY_KEY,
  COLLECTIONS_KEY: COLLECTIONS_KEY,
  ENVIRONMENTS_KEY: ENVIRONMENTS_KEY,
  ACTIVE_ENV_KEY: ACTIVE_ENV_KEY,
  MAX_HISTORY_ITEMS: MAX_HISTORY_ITEMS,
  generateId: generateId,

  loadHistory: loadHistory,
  saveHistoryList: saveHistoryList,
  addToHistory: addToHistory,
  removeFromHistory: removeFromHistory,
  clearHistoryList: clearHistoryList,

  loadCollections: loadCollections,
  saveCollectionsList: saveCollectionsList,
  createCollection: createCollection,
  deleteCollection: deleteCollection,
  renameCollection: renameCollection,
  addRequestToCollection: addRequestToCollection,
  removeRequestFromCollection: removeRequestFromCollection,
  renameRequestInCollection: renameRequestInCollection,

  loadEnvironments: loadEnvironments,
  saveEnvironmentsList: saveEnvironmentsList,
  loadActiveEnvironmentId: loadActiveEnvironmentId,
  saveActiveEnvironmentId: saveActiveEnvironmentId,
  createEnvironment: createEnvironment,
  deleteEnvironment: deleteEnvironment,
  renameEnvironment: renameEnvironment,
  setVariableInEnvironment: setVariableInEnvironment,
  removeVariableFromEnvironment: removeVariableFromEnvironment,
  findEnvironment: findEnvironment
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = storageModule;
}
if (typeof window !== 'undefined') {
  window.StorageModule = storageModule;
}
