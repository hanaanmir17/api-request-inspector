/**
 * env.js — Environment variable substitution logic.
 *
 * Pure, DOM-independent functions for finding and replacing {{variable}}
 * placeholders in strings, and recursively in plain objects/arrays.
 *
 * Substitution rule (documented behavior):
 *   - A placeholder looks like {{name}} where "name" may contain letters,
 *     digits, underscores, dots and hyphens, with optional surrounding
 *     whitespace inside the braces (e.g. {{ base_url }}).
 *   - If "name" exists as a key in the supplied variables object, the
 *     placeholder is replaced with its (string-coerced) value.
 *   - If "name" is NOT found in the variables object, the placeholder is
 *     left untouched in the output (including its braces), so the user can
 *     see exactly which variable was unresolved.
 *   - Text that merely looks brace-like but does not match the pattern
 *     (e.g. a single brace, "{notavar}", "{{ }}" with no name) is left
 *     completely as-is.
 */

var VAR_PATTERN = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

/**
 * Replace {{variable}} placeholders in a string using the given variables map.
 * Non-string input is returned unchanged.
 * @param {string} text
 * @param {Object<string,string>} variables
 * @returns {string}
 */
function substituteVariables(text, variables) {
  if (typeof text !== 'string' || text.length === 0) return text;
  var vars = variables || {};
  return text.replace(VAR_PATTERN, function (match, name) {
    if (Object.prototype.hasOwnProperty.call(vars, name) && vars[name] !== undefined && vars[name] !== null) {
      return String(vars[name]);
    }
    return match;
  });
}

/**
 * Recursively substitute variables through strings, arrays, and plain
 * objects. Non-string leaf values (numbers, booleans, null) pass through
 * unchanged.
 * @param {*} input
 * @param {Object<string,string>} variables
 * @returns {*}
 */
function substituteDeep(input, variables) {
  if (typeof input === 'string') {
    return substituteVariables(input, variables);
  }
  if (Array.isArray(input)) {
    return input.map(function (item) {
      return substituteDeep(item, variables);
    });
  }
  if (input && typeof input === 'object') {
    var out = {};
    Object.keys(input).forEach(function (key) {
      out[key] = substituteDeep(input[key], variables);
    });
    return out;
  }
  return input;
}

/**
 * Extract the unique list of variable names referenced in a string.
 * @param {string} text
 * @returns {string[]}
 */
function extractVariableNames(text) {
  if (typeof text !== 'string' || text.length === 0) return [];
  var names = [];
  var seen = {};
  var match;
  var re = new RegExp(VAR_PATTERN.source, 'g');
  while ((match = re.exec(text)) !== null) {
    if (!seen[match[1]]) {
      seen[match[1]] = true;
      names.push(match[1]);
    }
  }
  return names;
}

/**
 * Build a flat variables lookup object from an array of {key, value, enabled}
 * pairs (the shape used by the environment editor UI). Disabled or blank-key
 * rows are skipped.
 * @param {Array<{key:string,value:string,enabled?:boolean}>} rows
 * @returns {Object<string,string>}
 */
function environmentRowsToMap(rows) {
  var map = {};
  (rows || []).forEach(function (row) {
    if (!row) return;
    if (row.enabled === false) return;
    var key = (row.key || '').trim();
    if (!key) return;
    map[key] = row.value === undefined || row.value === null ? '' : String(row.value);
  });
  return map;
}

var envModule = {
  VAR_PATTERN: VAR_PATTERN,
  substituteVariables: substituteVariables,
  substituteDeep: substituteDeep,
  extractVariableNames: extractVariableNames,
  environmentRowsToMap: environmentRowsToMap
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = envModule;
}
if (typeof window !== 'undefined') {
  window.EnvModule = envModule;
}
