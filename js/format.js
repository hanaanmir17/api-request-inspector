/**
 * format.js — Request/response formatting and conversion logic.
 *
 * Pure, DOM-independent helper functions used by app.js to:
 *   - validate and pretty-print JSON
 *   - convert between the key-value-row array shape used by the UI editors
 *     and plain objects used for actual requests
 *   - build query strings
 *   - map HTTP status codes to a color class
 *   - do a light JSON syntax highlight (returns an HTML string)
 */

/**
 * @param {string} str
 * @returns {boolean}
 */
function isValidJSON(str) {
  if (typeof str !== 'string' || str.trim() === '') return false;
  try {
    JSON.parse(str);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Pretty-print a JSON string with the given indent width.
 * Throws a regular Error (with a helpful message) if the input is not
 * valid JSON — callers should catch this and show it in the UI.
 * @param {string} str
 * @param {number} [indent=2]
 * @returns {string}
 */
function prettyPrintJSON(str, indent) {
  var space = typeof indent === 'number' ? indent : 2;
  var parsed = JSON.parse(str);
  return JSON.stringify(parsed, null, space);
}

/**
 * Safe wrapper around prettyPrintJSON that never throws.
 * @param {string} str
 * @param {number} [indent=2]
 * @returns {{ok: boolean, value: string, error: string|null}}
 */
function tryPrettyPrintJSON(str, indent) {
  try {
    return { ok: true, value: prettyPrintJSON(str, indent), error: null };
  } catch (e) {
    return { ok: false, value: str, error: e.message };
  }
}

/**
 * Convert an array of {key, value, enabled} rows (as used by the headers /
 * params / form-body key-value editors) into a plain object. Rows with a
 * blank key, or with enabled === false, are skipped. Later duplicate keys
 * overwrite earlier ones.
 * @param {Array<{key:string,value:string,enabled?:boolean}>} rows
 * @returns {Object<string,string>}
 */
function kvArrayToObject(rows) {
  var obj = {};
  (rows || []).forEach(function (row) {
    if (!row) return;
    if (row.enabled === false) return;
    var key = (row.key || '').trim();
    if (!key) return;
    obj[key] = row.value === undefined || row.value === null ? '' : String(row.value);
  });
  return obj;
}

/**
 * Convert a plain object into an array of {key, value, enabled: true} rows,
 * suitable for populating a key-value editor.
 * @param {Object<string,string>} obj
 * @returns {Array<{key:string,value:string,enabled:boolean}>}
 */
function objectToKvArray(obj) {
  if (!obj || typeof obj !== 'object') return [];
  return Object.keys(obj).map(function (key) {
    return { key: key, value: obj[key], enabled: true };
  });
}

/**
 * Build a URL query string (without leading "?") from an object of
 * key/value pairs. Empty-key entries are skipped.
 * @param {Object<string,string>} paramsObj
 * @returns {string}
 */
function buildQueryString(paramsObj) {
  var pairs = [];
  Object.keys(paramsObj || {}).forEach(function (key) {
    if (!key) return;
    pairs.push(encodeURIComponent(key) + '=' + encodeURIComponent(paramsObj[key]));
  });
  return pairs.join('&');
}

/**
 * Decode the name part of a raw "name=value" query string pair. Returns the
 * raw name if it is not valid percent-encoding.
 * @param {string} pair
 * @returns {string}
 */
function queryParamName(pair) {
  var name = pair.split('=')[0].replace(/\+/g, ' ');
  try {
    return decodeURIComponent(name);
  } catch (e) {
    return name;
  }
}

/**
 * Attach/merge query params onto a base URL, replacing any params with the
 * same key already present in the URL's own query string.
 * @param {string} baseUrl
 * @param {Object<string,string>} paramsObj
 * @returns {string}
 */
function applyQueryParams(baseUrl, paramsObj) {
  if (!paramsObj || Object.keys(paramsObj).length === 0) return baseUrl;
  var extra = buildQueryString(paramsObj);
  if (!extra) return baseUrl;
  var hashIndex = baseUrl.indexOf('#');
  var hash = '';
  var urlNoHash = baseUrl;
  if (hashIndex !== -1) {
    hash = baseUrl.slice(hashIndex);
    urlNoHash = baseUrl.slice(0, hashIndex);
  }
  var queryIndex = urlNoHash.indexOf('?');
  if (queryIndex === -1) return urlNoHash + '?' + extra + hash;

  var kept = urlNoHash.slice(queryIndex + 1).split('&').filter(function (pair) {
    return pair && !Object.prototype.hasOwnProperty.call(paramsObj, queryParamName(pair));
  });
  return urlNoHash.slice(0, queryIndex) + '?' + kept.concat(extra).join('&') + hash;
}

/**
 * Map an HTTP status code to a CSS-friendly class suffix.
 * @param {number} status
 * @returns {'2xx'|'3xx'|'4xx'|'5xx'|'other'}
 */
function getStatusClass(status) {
  var n = Number(status);
  if (!Number.isFinite(n)) return 'other';
  if (n >= 200 && n < 300) return '2xx';
  if (n >= 300 && n < 400) return '3xx';
  if (n >= 400 && n < 500) return '4xx';
  if (n >= 500 && n < 600) return '5xx';
  return 'other';
}

/**
 * Map an HTTP status code straight to a hex color, for callers that don't
 * want to rely on CSS classes (e.g. inline-styled history badges).
 * @param {number} status
 * @returns {string} hex color
 */
function getStatusColor(status) {
  var cls = getStatusClass(status);
  var colors = {
    '2xx': '#4caf50',
    '3xx': '#2196f3',
    '4xx': '#ff9800',
    '5xx': '#f44336',
    other: '#9e9e9e'
  };
  return colors[cls];
}

/**
 * Format a duration in milliseconds for display (e.g. 950 -> "950 ms",
 * 2350 -> "2.35 s").
 * @param {number} ms
 * @returns {string}
 */
function formatDuration(ms) {
  var n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1000) return Math.round(n) + ' ms';
  return (n / 1000).toFixed(2) + ' s';
}

/**
 * Escape a string for safe insertion into HTML.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Very small JSON syntax highlighter. Takes an already pretty-printed JSON
 * string and returns an HTML string with <span class="tok-*"> wrappers
 * around keys, strings, numbers, booleans and null. Pure string -> string,
 * no DOM access, so it's unit-testable.
 * @param {string} jsonString
 * @returns {string}
 */
function syntaxHighlightJSON(jsonString) {
  var pattern = /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false)\b|\bnull\b|-?\d+(\.\d+)?([eE][+-]?\d+)?)/g;
  var result = '';
  var lastIndex = 0;
  var match;
  while ((match = pattern.exec(jsonString)) !== null) {
    result += escapeHtml(jsonString.slice(lastIndex, match.index));
    var token = match[0];
    var cls = 'tok-number';
    if (/^"/.test(token)) {
      cls = /:$/.test(token) ? 'tok-key' : 'tok-string';
    } else if (/true|false/.test(token)) {
      cls = 'tok-boolean';
    } else if (/null/.test(token)) {
      cls = 'tok-null';
    }
    result += '<span class="' + cls + '">' + escapeHtml(token) + '</span>';
    lastIndex = pattern.lastIndex;
  }
  result += escapeHtml(jsonString.slice(lastIndex));
  return result;
}

/**
 * Guess whether a response body/content-type pair should be treated as JSON.
 * @param {string} contentType
 * @param {string} bodyText
 * @returns {boolean}
 */
function looksLikeJSON(contentType, bodyText) {
  if (contentType && /json/i.test(contentType)) return true;
  if (typeof bodyText === 'string') {
    var trimmed = bodyText.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      return isValidJSON(trimmed);
    }
  }
  return false;
}

var formatModule = {
  isValidJSON: isValidJSON,
  prettyPrintJSON: prettyPrintJSON,
  tryPrettyPrintJSON: tryPrettyPrintJSON,
  kvArrayToObject: kvArrayToObject,
  objectToKvArray: objectToKvArray,
  buildQueryString: buildQueryString,
  applyQueryParams: applyQueryParams,
  getStatusClass: getStatusClass,
  getStatusColor: getStatusColor,
  formatDuration: formatDuration,
  escapeHtml: escapeHtml,
  syntaxHighlightJSON: syntaxHighlightJSON,
  looksLikeJSON: looksLikeJSON
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = formatModule;
}
if (typeof window !== 'undefined') {
  window.FormatModule = formatModule;
}
