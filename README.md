# API Request Inspector

[![Portfolio Projects](https://img.shields.io/badge/Portfolio-Projects-2088FF?style=flat-square&logo=github&logoColor=white)](https://github.com/users/hanaanmir17/projects/2)
[![CI](https://github.com/hanaanmir17/api-request-inspector/actions/workflows/ci.yml/badge.svg)](https://github.com/hanaanmir17/api-request-inspector/actions/workflows/ci.yml)

A lightweight, Postman-style HTTP client that runs entirely in the browser. Build a request, send it for real using the native `fetch` API, and inspect the actual status code, timing, headers, and body that come back — no backend, no build step, no framework.

## Description

API Request Inspector is a single-page tool for composing and sending real HTTP requests and inspecting real responses. It is built with plain HTML, CSS, and vanilla JavaScript so it can be opened directly in a browser or hosted for free on GitHub Pages. It's meant as a small, practical diagnostic utility in the spirit of the everyday work of testing endpoints, reading response headers, and tracking down why a request failed — the kind of hands-on API troubleshooting a Technical Support Engineer does daily.

## Features

- **Request builder** — method dropdown (GET, POST, PUT, PATCH, DELETE, HEAD), URL field, and key-value editors for query parameters and headers.
- **Body editor** — raw JSON mode with a one-click "Format JSON" button that validates and pretty-prints, or a simple key-value form-urlencoded mode.
- **Real requests, real responses** — every send uses the browser's `fetch` API against the actual target server. Nothing is mocked.
- **Response viewer** — status code and status text color-coded by class (2xx green, 3xx blue, 4xx orange, 5xx red), response time in milliseconds, full response headers, and a pretty-printed, lightly syntax-highlighted JSON body when the response is JSON.
- **Request history** — every request you send is saved to `localStorage` (method, URL, headers, body, timestamp) and listed in the sidebar. Click any history entry to reload it into the builder.
- **Collections** — save named requests into named collections for later reuse, all persisted in `localStorage`. Click a saved request to load it back into the builder.
- **Environments** — define named environments (e.g. "Local", "Staging", "Production"), each with its own `{{variable}}` key-value store (e.g. `{{base_url}}`, `{{token}}`). Variables are substituted into the URL, headers, and body before the request is sent.

## Known limitation: CORS

This tool sends requests directly from your browser tab using `fetch`, with no proxy server in between. That means it is subject to the same-origin policy and CORS (Cross-Origin Resource Sharing) rules that every browser enforces:

- If the API you're calling does not respond with an `Access-Control-Allow-Origin` header that permits your origin, the browser will **block the response from being read**, even if the server actually processed the request successfully.
- This shows up as a network error in the response panel (for example, "Network error or blocked by CORS") rather than a normal HTTP status code, because the browser refuses to hand the response back to JavaScript.
- This is expected behavior and a real constraint of any purely client-side, no-backend HTTP tool — it is not a bug in this app. Dedicated tools like Postman or Insomnia get around it by routing requests through a native app or desktop process instead of a browser tab, which sidesteps CORS entirely.
- To try the tool against something guaranteed to work, use a CORS-friendly public test API such as `https://jsonplaceholder.typicode.com/todos/1` or `https://httpbin.org/get`.

## How to use

1. Open `index.html` in a browser (double-click it, or serve the folder with any static file server — no build step is required).
2. Pick a method and enter a URL, e.g. `https://jsonplaceholder.typicode.com/todos/1`.
3. Optionally add query parameters and headers in the **Params** and **Headers** tabs.
4. Optionally add a body in the **Body** tab: choose **Raw JSON** and click **Format JSON** to validate/pretty-print it, or choose **Form (urlencoded)** and fill in key-value fields.
5. Click **Send**. The response panel shows the status, timing, headers, and body.
6. Every send is automatically added to the **History** panel on the left; click any entry to reload it into the builder.
7. Click **Save** to store the current request into a collection (create a collection first from the **Collections** tab if you don't have one yet).
8. Click **Manage** next to the environment dropdown to create environments and define `{{variable}}` values. Reference a variable anywhere in the URL, headers, or body as `{{name}}`, then pick that environment from the dropdown before sending — variables are substituted automatically. Any variable that isn't defined in the active environment is left in the text as-is (e.g. `{{unknown}}`), so typos are easy to spot.

## Project structure

```
api-request-inspector/
├── index.html          # markup only
├── css/
│   └── styles.css      # dark theme styling
├── js/
│   ├── env.js           # pure variable-substitution logic (exported, testable)
│   ├── format.js         # pure request/response formatting & conversion logic
│   ├── storage.js        # pure localStorage-backed CRUD logic for history/collections/environments
│   └── app.js             # DOM wiring / event handling, built on top of the modules above
├── tests/
│   ├── env.test.js
│   ├── format.test.js
│   └── storage.test.js
├── .github/workflows/ci.yml
├── package.json
├── LICENSE
└── README.md
```

The three logic modules (`env.js`, `format.js`, `storage.js`) contain only pure functions with no DOM access. Each attaches its exports to `module.exports` (for Node/tests) and to a `window.*` namespace object (for the browser), so the exact same code is exercised by both the app and the test suite.

## Running the tests

This project uses Node's built-in test runner — no test framework dependency needed.

```bash
npm test
```

which runs:

```bash
node --test tests/
```

Tests cover environment variable substitution (multiple variables, undefined variables, non-variable braces), JSON validation/pretty-printing, header/query-param key-value conversion, `localStorage`-backed collection and environment CRUD (using a mock storage object), and response status-class color coding.

## Continuous integration

`.github/workflows/ci.yml` runs `npm test` on every push and pull request using Node 20.

## Author

Hanaan Mir
