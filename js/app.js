/**
 * app.js — DOM wiring for API Request Inspector.
 *
 * This file is intentionally the only place that touches the DOM. All
 * actual logic (variable substitution, formatting, persistence) lives in
 * env.js, format.js and storage.js as pure, unit-tested functions that this
 * file simply calls.
 */
(function () {
  'use strict';

  var Env = window.EnvModule;
  var Format = window.FormatModule;
  var Storage = window.StorageModule;

  /* ------------------------------ State ------------------------------ */

  var state = {
    paramsRows: [{ key: '', value: '', enabled: true }],
    headersRows: [{ key: '', value: '', enabled: true }],
    formRows: [{ key: '', value: '', enabled: true }],
    bodyType: 'none',
    environments: Storage.loadEnvironments(),
    activeEnvId: Storage.loadActiveEnvironmentId(),
    collections: Storage.loadCollections(),
    history: Storage.loadHistory(),
    selectedEnvIdInModal: null
  };

  /* ------------------------------ Helpers ----------------------------- */

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message, kind) {
    var el = $('toast');
    el.textContent = message;
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () {
      el.hidden = true;
    }, 3200);
  }

  function activeVariables() {
    var env = Storage.findEnvironment(state.environments, state.activeEnvId);
    if (!env) return {};
    return Env.environmentRowsToMap(env.variables);
  }

  /* --------------------------- KV row editors -------------------------- */

  function renderKvEditor(containerId, rows, onChange) {
    var container = $(containerId);
    container.innerHTML = '';
    rows.forEach(function (row, index) {
      var rowEl = document.createElement('div');
      rowEl.className = 'kv-row';

      var enabledBox = document.createElement('input');
      enabledBox.type = 'checkbox';
      enabledBox.checked = row.enabled !== false;
      enabledBox.title = 'Enabled';
      enabledBox.addEventListener('change', function () {
        row.enabled = enabledBox.checked;
        onChange();
      });

      var keyInput = document.createElement('input');
      keyInput.type = 'text';
      keyInput.placeholder = 'Key';
      keyInput.value = row.key || '';
      keyInput.addEventListener('input', function () {
        row.key = keyInput.value;
        onChange();
      });

      var valueInput = document.createElement('input');
      valueInput.type = 'text';
      valueInput.placeholder = 'Value';
      valueInput.value = row.value || '';
      valueInput.addEventListener('input', function () {
        row.value = valueInput.value;
        onChange();
      });

      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'kv-remove';
      removeBtn.textContent = '✕';
      removeBtn.title = 'Remove row';
      removeBtn.addEventListener('click', function () {
        rows.splice(index, 1);
        if (rows.length === 0) rows.push({ key: '', value: '', enabled: true });
        renderKvEditor(containerId, rows, onChange);
        onChange();
      });

      rowEl.appendChild(enabledBox);
      rowEl.appendChild(keyInput);
      rowEl.appendChild(valueInput);
      rowEl.appendChild(removeBtn);
      container.appendChild(rowEl);
    });
  }

  function renderParamsEditor() {
    renderKvEditor('params-editor', state.paramsRows, function () {});
  }
  function renderHeadersEditor() {
    renderKvEditor('headers-editor', state.headersRows, function () {});
  }
  function renderFormEditor() {
    renderKvEditor('form-editor', state.formRows, function () {});
  }

  $('btn-add-param').addEventListener('click', function () {
    state.paramsRows.push({ key: '', value: '', enabled: true });
    renderParamsEditor();
  });
  $('btn-add-header').addEventListener('click', function () {
    state.headersRows.push({ key: '', value: '', enabled: true });
    renderHeadersEditor();
  });
  $('btn-add-form-field').addEventListener('click', function () {
    state.formRows.push({ key: '', value: '', enabled: true });
    renderFormEditor();
  });

  /* ------------------------------ Tabs -------------------------------- */

  function wireTabs(navId) {
    var nav = $(navId);
    var tabs = nav.querySelectorAll('.tab');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        var container = nav.parentElement;
        container.querySelectorAll(':scope > .tab-panel').forEach(function (panel) {
          panel.classList.toggle('active', panel.getAttribute('data-tab-panel') === tab.getAttribute('data-tab'));
        });
      });
    });
  }
  wireTabs('request-tabs');
  wireTabs('response-tabs');

  document.querySelectorAll('.sidebar-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      document.querySelectorAll('.sidebar-tab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      document.querySelectorAll('.sidebar-panel').forEach(function (p) {
        p.classList.toggle('active', p.id === 'panel-' + tab.getAttribute('data-panel'));
      });
    });
  });

  document.querySelectorAll('input[name="body-type"]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      state.bodyType = radio.value;
      $('body-mode-json').hidden = state.bodyType !== 'json';
      $('body-mode-form').hidden = state.bodyType !== 'form';
    });
  });

  /* ---------------------------- Body / JSON ---------------------------- */

  $('btn-format-json').addEventListener('click', function () {
    var textarea = $('body-json');
    var result = Format.tryPrettyPrintJSON(textarea.value);
    var status = $('json-status');
    if (result.ok) {
      textarea.value = result.value;
      status.textContent = 'Valid JSON';
      status.className = 'json-status ok';
    } else {
      status.textContent = 'Invalid JSON: ' + result.error;
      status.className = 'json-status error';
    }
  });

  $('body-json').addEventListener('input', function () {
    $('json-status').textContent = '';
    $('json-status').className = 'json-status';
  });

  /* ------------------------------ Sending ------------------------------ */

  function buildRequestFromForm() {
    var method = $('method-select').value;
    var rawUrl = $('url-input').value.trim();
    var headersObj = Format.kvArrayToObject(state.headersRows);
    var paramsObj = Format.kvArrayToObject(state.paramsRows);
    var bodyType = state.bodyType;
    var rawBody = bodyType === 'json' ? $('body-json').value : '';
    var formObj = bodyType === 'form' ? Format.kvArrayToObject(state.formRows) : null;

    return {
      method: method,
      url: rawUrl,
      headers: headersObj,
      params: paramsObj,
      bodyType: bodyType,
      rawBody: rawBody,
      formObj: formObj
    };
  }

  function applySubstitution(request) {
    var vars = activeVariables();
    var url = Env.substituteVariables(request.url, vars);
    var headers = Env.substituteDeep(request.headers, vars);
    var params = Env.substituteDeep(request.params, vars);
    var rawBody = Env.substituteVariables(request.rawBody, vars);
    var formObj = request.formObj ? Env.substituteDeep(request.formObj, vars) : null;
    return Object.assign({}, request, {
      url: url,
      headers: headers,
      params: params,
      rawBody: rawBody,
      formObj: formObj
    });
  }

  async function sendRequest() {
    var built = buildRequestFromForm();
    if (!built.url) {
      showToast('Enter a URL first.', 'error');
      return;
    }
    var resolved = applySubstitution(built);
    var finalUrl = Format.applyQueryParams(resolved.url, resolved.params);

    var fetchOptions = { method: resolved.method, headers: resolved.headers };

    if (resolved.bodyType === 'json' && resolved.rawBody.trim()) {
      fetchOptions.body = resolved.rawBody;
      if (!Object.keys(resolved.headers).some(function (h) { return h.toLowerCase() === 'content-type'; })) {
        fetchOptions.headers = Object.assign({}, fetchOptions.headers, { 'Content-Type': 'application/json' });
      }
    } else if (resolved.bodyType === 'form' && resolved.formObj) {
      fetchOptions.body = Format.buildQueryString(resolved.formObj);
      if (!Object.keys(resolved.headers).some(function (h) { return h.toLowerCase() === 'content-type'; })) {
        fetchOptions.headers = Object.assign({}, fetchOptions.headers, { 'Content-Type': 'application/x-www-form-urlencoded' });
      }
    }

    if (resolved.method === 'GET' || resolved.method === 'HEAD') {
      delete fetchOptions.body;
    }

    setSendingUi(true);
    var start = performance.now();
    try {
      var response = await fetch(finalUrl, fetchOptions);
      var elapsed = performance.now() - start;
      var bodyText = await response.text();
      var responseHeaders = {};
      response.headers.forEach(function (value, key) {
        responseHeaders[key] = value;
      });
      renderResponse({
        ok: true,
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
        bodyText: bodyText,
        timeMs: elapsed
      });
      recordHistory(built, finalUrl, { status: response.status, timeMs: elapsed });
    } catch (err) {
      var elapsedErr = performance.now() - start;
      renderResponse({
        ok: false,
        errorMessage: describeFetchError(err),
        timeMs: elapsedErr
      });
      recordHistory(built, finalUrl, { status: null, timeMs: elapsedErr, error: describeFetchError(err) });
    } finally {
      setSendingUi(false);
    }
  }

  function describeFetchError(err) {
    var msg = (err && err.message) || String(err);
    if (/Failed to fetch|NetworkError|TypeError/i.test(msg)) {
      return 'Network error or blocked by CORS: ' + msg +
        '. If the target API does not send Access-Control-Allow-Origin headers, the browser blocks reading the response. Try a CORS-friendly API (e.g. https://httpbin.org or https://jsonplaceholder.typicode.com).';
    }
    return msg;
  }

  function setSendingUi(isSending) {
    var btn = $('btn-send');
    btn.disabled = isSending;
    btn.textContent = isSending ? 'Sending...' : 'Send';
  }

  /* ---------------------------- Response UI ----------------------------- */

  function renderResponse(result) {
    var statusBar = $('response-status-bar');
    var responseTabs = $('response-tabs');
    var bodyEl = $('response-body');
    var headersTable = $('response-headers-table').querySelector('tbody');

    if (!result.ok) {
      statusBar.innerHTML = '';
      var errPill = document.createElement('span');
      errPill.className = 'status-pill status-5xx';
      errPill.textContent = 'ERROR';
      var timeSpan = document.createElement('span');
      timeSpan.className = 'response-meta-item';
      timeSpan.textContent = 'Time: ' + Format.formatDuration(result.timeMs);
      statusBar.appendChild(errPill);
      statusBar.appendChild(timeSpan);
      responseTabs.hidden = true;
      bodyEl.innerHTML = '';
      bodyEl.textContent = result.errorMessage;
      headersTable.innerHTML = '';
      return;
    }

    var cls = Format.getStatusClass(result.status);
    statusBar.innerHTML = '';
    var pill = document.createElement('span');
    pill.className = 'status-pill status-' + cls;
    pill.textContent = result.status + ' ' + result.statusText;
    var time = document.createElement('span');
    time.className = 'response-meta-item';
    time.textContent = 'Time: ' + Format.formatDuration(result.timeMs);
    var size = document.createElement('span');
    size.className = 'response-meta-item';
    size.textContent = 'Size: ' + new Blob([result.bodyText || '']).size + ' B';
    statusBar.appendChild(pill);
    statusBar.appendChild(time);
    statusBar.appendChild(size);
    responseTabs.hidden = false;

    var contentType = result.headers['content-type'] || '';
    if (Format.looksLikeJSON(contentType, result.bodyText)) {
      var pretty = Format.tryPrettyPrintJSON(result.bodyText);
      bodyEl.innerHTML = Format.syntaxHighlightJSON(pretty.ok ? pretty.value : result.bodyText);
    } else {
      bodyEl.textContent = result.bodyText;
    }

    headersTable.innerHTML = '';
    Object.keys(result.headers).forEach(function (key) {
      var tr = document.createElement('tr');
      var tdKey = document.createElement('td');
      tdKey.textContent = key;
      var tdVal = document.createElement('td');
      tdVal.textContent = result.headers[key];
      tr.appendChild(tdKey);
      tr.appendChild(tdVal);
      headersTable.appendChild(tr);
    });
  }

  /* ------------------------------ History ------------------------------ */

  function recordHistory(built, finalUrl, outcome) {
    var entry = {
      method: built.method,
      url: built.url,
      resolvedUrl: finalUrl,
      headers: built.headers,
      params: built.params,
      bodyType: built.bodyType,
      rawBody: built.rawBody,
      formObj: built.formObj,
      status: outcome.status,
      error: outcome.error || null,
      timeMs: outcome.timeMs,
      timestamp: new Date().toISOString()
    };
    state.history = Storage.addToHistory(state.history, entry);
    Storage.saveHistoryList(state.history);
    renderHistoryList();
  }

  function renderHistoryList() {
    var list = $('history-list');
    var empty = $('history-empty');
    list.innerHTML = '';
    if (state.history.length === 0) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    state.history.forEach(function (entry) {
      var li = document.createElement('li');
      li.className = 'history-item';
      var top = document.createElement('div');
      top.className = 'history-item-top';
      var badge = document.createElement('span');
      badge.className = 'method-badge m-' + entry.method;
      badge.textContent = entry.method;
      var urlSpan = document.createElement('span');
      urlSpan.className = 'history-item-url';
      urlSpan.textContent = entry.url;
      top.appendChild(badge);
      top.appendChild(urlSpan);

      var meta = document.createElement('div');
      meta.className = 'history-item-meta';
      var statusText = entry.status ? String(entry.status) : (entry.error ? 'error' : '-');
      meta.innerHTML = '<span>' + statusText + '</span><span>' + new Date(entry.timestamp).toLocaleTimeString() + '</span>';

      li.appendChild(top);
      li.appendChild(meta);
      li.addEventListener('click', function () {
        loadRequestIntoBuilder(entry);
      });
      list.appendChild(li);
    });
  }

  $('btn-clear-history').addEventListener('click', function () {
    state.history = Storage.clearHistoryList();
    Storage.saveHistoryList(state.history);
    renderHistoryList();
  });

  function loadRequestIntoBuilder(entry) {
    $('method-select').value = entry.method;
    $('url-input').value = entry.url;
    state.headersRows = Format.objectToKvArray(entry.headers || {});
    if (state.headersRows.length === 0) state.headersRows = [{ key: '', value: '', enabled: true }];
    state.paramsRows = Format.objectToKvArray(entry.params || {});
    if (state.paramsRows.length === 0) state.paramsRows = [{ key: '', value: '', enabled: true }];
    renderHeadersEditor();
    renderParamsEditor();

    state.bodyType = entry.bodyType || 'none';
    document.querySelectorAll('input[name="body-type"]').forEach(function (r) {
      r.checked = r.value === state.bodyType;
    });
    $('body-mode-json').hidden = state.bodyType !== 'json';
    $('body-mode-form').hidden = state.bodyType !== 'form';
    $('body-json').value = entry.rawBody || '';
    state.formRows = Format.objectToKvArray(entry.formObj || {});
    if (state.formRows.length === 0) state.formRows = [{ key: '', value: '', enabled: true }];
    renderFormEditor();

    showToast('Loaded into builder.', 'success');
  }

  /* ----------------------------- Collections ---------------------------- */

  function renderCollectionsList() {
    var container = $('collections-list');
    var empty = $('collections-empty');
    container.innerHTML = '';
    if (state.collections.length === 0) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    state.collections.forEach(function (col) {
      var block = document.createElement('div');
      block.className = 'collection-block';

      var header = document.createElement('div');
      header.className = 'collection-header';
      var nameSpan = document.createElement('span');
      nameSpan.textContent = col.name;
      var actions = document.createElement('span');
      actions.className = 'collection-header-actions';

      var renameBtn = document.createElement('button');
      renameBtn.className = 'btn btn-ghost btn-small';
      renameBtn.type = 'button';
      renameBtn.textContent = 'Rename';
      renameBtn.addEventListener('click', function () {
        var input = document.createElement('input');
        input.type = 'text';
        input.value = col.name;
        input.className = 'inline-rename-input';
        header.replaceChild(input, nameSpan);
        input.focus();
        input.select();
        function commit() {
          var newName = input.value.trim();
          if (newName && newName !== col.name) {
            state.collections = Storage.renameCollection(state.collections, col.id, newName);
            Storage.saveCollectionsList(state.collections);
          }
          renderCollectionsList();
        }
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') renderCollectionsList();
        });
        input.addEventListener('blur', commit);
      });

      var deleteBtn = document.createElement('button');
      deleteBtn.className = 'btn btn-ghost btn-small';
      deleteBtn.type = 'button';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', function () {
        if (confirm('Delete collection "' + col.name + '"?')) {
          state.collections = Storage.deleteCollection(state.collections, col.id);
          Storage.saveCollectionsList(state.collections);
          renderCollectionsList();
        }
      });

      actions.appendChild(renameBtn);
      actions.appendChild(deleteBtn);
      header.appendChild(nameSpan);
      header.appendChild(actions);
      block.appendChild(header);

      var reqsWrap = document.createElement('div');
      reqsWrap.className = 'collection-requests';
      if (col.requests.length === 0) {
        var noReq = document.createElement('p');
        noReq.className = 'empty-hint';
        noReq.textContent = 'No saved requests.';
        reqsWrap.appendChild(noReq);
      }
      col.requests.forEach(function (req) {
        var row = document.createElement('div');
        row.className = 'collection-request-row';

        var main = document.createElement('div');
        main.className = 'row-main';
        var badge = document.createElement('span');
        badge.className = 'method-badge m-' + req.method;
        badge.textContent = req.method;
        var nameEl = document.createElement('span');
        nameEl.className = 'name';
        nameEl.textContent = req.name || req.url;
        main.appendChild(badge);
        main.appendChild(nameEl);
        main.addEventListener('click', function () {
          loadRequestIntoBuilder(req);
        });

        var rowActions = document.createElement('span');
        rowActions.className = 'row-actions';
        var del = document.createElement('button');
        del.type = 'button';
        del.textContent = '✕';
        del.title = 'Remove from collection';
        del.addEventListener('click', function (e) {
          e.stopPropagation();
          state.collections = Storage.removeRequestFromCollection(state.collections, col.id, req.id);
          Storage.saveCollectionsList(state.collections);
          renderCollectionsList();
        });
        rowActions.appendChild(del);

        row.appendChild(main);
        row.appendChild(rowActions);
        reqsWrap.appendChild(row);
      });
      block.appendChild(reqsWrap);
      container.appendChild(block);
    });
  }

  $('btn-add-collection').addEventListener('click', function () {
    var input = $('new-collection-name');
    var name = input.value.trim();
    if (!name) {
      showToast('Enter a collection name.', 'error');
      return;
    }
    state.collections = Storage.createCollection(state.collections, name);
    Storage.saveCollectionsList(state.collections);
    input.value = '';
    renderCollectionsList();
  });

  function renderSaveCollectionSelect() {
    var select = $('save-collection-select');
    select.innerHTML = '';
    var noneHint = $('save-no-collections-hint');
    var newNameInput = $('save-new-collection-name');
    if (state.collections.length === 0) {
      noneHint.hidden = false;
      newNameInput.hidden = false;
      select.hidden = true;
    } else {
      noneHint.hidden = true;
      newNameInput.hidden = true;
      select.hidden = false;
      state.collections.forEach(function (c) {
        var opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name;
        select.appendChild(opt);
      });
      var newOpt = document.createElement('option');
      newOpt.value = '__new__';
      newOpt.textContent = '+ New collection...';
      select.appendChild(newOpt);
    }
  }

  $('save-collection-select').addEventListener('change', function () {
    var newNameInput = $('save-new-collection-name');
    newNameInput.hidden = $('save-collection-select').value !== '__new__';
  });

  $('btn-save-request').addEventListener('click', function () {
    if (!$('url-input').value.trim()) {
      showToast('Enter a URL first.', 'error');
      return;
    }
    $('save-request-name').value = $('url-input').value;
    renderSaveCollectionSelect();
    $('save-modal-overlay').hidden = false;
  });

  $('btn-close-save-modal').addEventListener('click', function () {
    $('save-modal-overlay').hidden = true;
  });

  $('btn-confirm-save').addEventListener('click', function () {
    var reqName = $('save-request-name').value.trim();
    if (!reqName) {
      showToast('Enter a request name.', 'error');
      return;
    }

    var collectionId;
    if (state.collections.length === 0 || $('save-collection-select').value === '__new__') {
      var newName = state.collections.length === 0
        ? $('save-new-collection-name').value.trim() || 'My Collection'
        : $('save-new-collection-name').value.trim();
      if (!newName) {
        showToast('Enter a new collection name.', 'error');
        return;
      }
      state.collections = Storage.createCollection(state.collections, newName);
      collectionId = state.collections[state.collections.length - 1].id;
    } else {
      collectionId = $('save-collection-select').value;
    }

    var built = buildRequestFromForm();
    var toSave = {
      name: reqName,
      method: built.method,
      url: built.url,
      headers: built.headers,
      params: built.params,
      bodyType: built.bodyType,
      rawBody: built.rawBody,
      formObj: built.formObj
    };
    state.collections = Storage.addRequestToCollection(state.collections, collectionId, toSave);
    Storage.saveCollectionsList(state.collections);
    renderCollectionsList();
    $('save-modal-overlay').hidden = true;
    showToast('Request saved.', 'success');
  });

  /* ---------------------------- Environments ---------------------------- */

  function renderEnvSelect() {
    var select = $('env-select');
    select.innerHTML = '<option value="">No environment</option>';
    state.environments.forEach(function (env) {
      var opt = document.createElement('option');
      opt.value = env.id;
      opt.textContent = env.name;
      select.appendChild(opt);
    });
    select.value = state.activeEnvId || '';
  }

  $('env-select').addEventListener('change', function () {
    state.activeEnvId = $('env-select').value || null;
    Storage.saveActiveEnvironmentId(state.activeEnvId);
  });

  function renderEnvModalList() {
    var list = $('env-list');
    list.innerHTML = '';
    state.environments.forEach(function (env) {
      var li = document.createElement('li');
      li.className = 'env-item' + (env.id === state.selectedEnvIdInModal ? ' active' : '');
      var span = document.createElement('span');
      span.textContent = env.name;
      var actions = document.createElement('span');

      var renameBtn = document.createElement('button');
      renameBtn.className = 'btn btn-ghost btn-small';
      renameBtn.type = 'button';
      renameBtn.textContent = 'Rename';
      renameBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var input = document.createElement('input');
        input.type = 'text';
        input.value = env.name;
        input.className = 'inline-rename-input';
        li.replaceChild(input, span);
        input.focus();
        input.select();
        function commit() {
          var newName = input.value.trim();
          if (newName && newName !== env.name) {
            state.environments = Storage.renameEnvironment(state.environments, env.id, newName);
            Storage.saveEnvironmentsList(state.environments);
          }
          renderEnvModalList();
          renderEnvSelect();
        }
        input.addEventListener('keydown', function (evt) {
          if (evt.key === 'Enter') commit();
          if (evt.key === 'Escape') renderEnvModalList();
        });
        input.addEventListener('blur', commit);
      });

      var delBtn = document.createElement('button');
      delBtn.className = 'btn btn-ghost btn-small';
      delBtn.type = 'button';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (confirm('Delete environment "' + env.name + '"?')) {
          state.environments = Storage.deleteEnvironment(state.environments, env.id);
          Storage.saveEnvironmentsList(state.environments);
          if (state.selectedEnvIdInModal === env.id) state.selectedEnvIdInModal = null;
          if (state.activeEnvId === env.id) {
            state.activeEnvId = null;
            Storage.saveActiveEnvironmentId(null);
          }
          renderEnvModalList();
          renderEnvVarsPanel();
          renderEnvSelect();
        }
      });

      actions.appendChild(renameBtn);
      actions.appendChild(delBtn);
      li.appendChild(span);
      li.appendChild(actions);
      li.addEventListener('click', function () {
        state.selectedEnvIdInModal = env.id;
        renderEnvModalList();
        renderEnvVarsPanel();
      });
      list.appendChild(li);
    });
  }

  function renderEnvVarsPanel() {
    var heading = $('env-vars-heading');
    var env = Storage.findEnvironment(state.environments, state.selectedEnvIdInModal);
    if (!env) {
      heading.textContent = 'Select an environment';
      $('env-vars-editor').innerHTML = '';
      return;
    }
    heading.textContent = env.name + ' variables';
    renderKvEditor('env-vars-editor', env.variables, function () {
      Storage.saveEnvironmentsList(state.environments);
      renderEnvSelect();
    });
  }

  $('btn-manage-env').addEventListener('click', function () {
    $('env-modal-overlay').hidden = false;
    renderEnvModalList();
    renderEnvVarsPanel();
  });
  $('btn-close-env-modal').addEventListener('click', function () {
    $('env-modal-overlay').hidden = true;
    Storage.saveEnvironmentsList(state.environments);
    renderEnvSelect();
  });

  $('btn-add-env').addEventListener('click', function () {
    var input = $('new-env-name');
    var name = input.value.trim();
    if (!name) {
      showToast('Enter an environment name.', 'error');
      return;
    }
    state.environments = Storage.createEnvironment(state.environments, name);
    Storage.saveEnvironmentsList(state.environments);
    input.value = '';
    state.selectedEnvIdInModal = state.environments[state.environments.length - 1].id;
    renderEnvModalList();
    renderEnvVarsPanel();
    renderEnvSelect();
  });

  $('btn-add-env-var').addEventListener('click', function () {
    var env = Storage.findEnvironment(state.environments, state.selectedEnvIdInModal);
    if (!env) {
      showToast('Select or create an environment first.', 'error');
      return;
    }
    env.variables.push({ key: '', value: '', enabled: true });
    renderEnvVarsPanel();
  });

  /* ------------------------------- Send --------------------------------- */

  $('btn-send').addEventListener('click', sendRequest);
  $('url-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') sendRequest();
  });

  /* ------------------------------- Init ---------------------------------- */

  renderParamsEditor();
  renderHeadersEditor();
  renderFormEditor();
  renderHistoryList();
  renderCollectionsList();
  renderEnvSelect();
})();
