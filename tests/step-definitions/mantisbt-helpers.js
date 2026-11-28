'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions and no hooks. It holds the plumbing the steps use and that
// another pack can require instead of copying: the wait budget, presence assertions with friendly errors, URL
// building, the users registry, signing in (the two forms of the login, and a session put back: its cookies), the
// site's own REST API as the managing account (the test content a scenario makes and removes), the open issue and its
// fields, and the issues a scenario made, which go after it.
//
// Everything here builds on webship-js's own helpers (`gotoUrl`, `smartSettle`, `waitForPageLoad`, `friendly`) so the
// steps behave like the core webship-js steps.

const { gotoUrl, smartSettle, waitForPageLoad, friendly } = require('webship-js/tests/step-definitions/webship');

let playwright;
try { playwright = require('playwright'); } catch { playwright = require(require.resolve('playwright', { paths: [require.resolve('webship-js/package.json')] })); }

/**
 * The per-assertion wait budget: `minWaitTime.page` from cucumber.js, at least 15 seconds (the site's screens load
 * their data after the page), so a slow screen does not fail an assertion that would pass a moment later. Kept below
 * webship-js's 45 second step timeout.
 *
 * @param {object} world
 * @returns {number}
 */
function budget(world) {
  return Math.max((world && world.minWaitTime && world.minWaitTime.page) || 0, 15000);
}

/**
 * Escape a literal string for use in a RegExp.
 *
 * @param {string} text
 * @returns {string}
 */
function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * A RegExp that matches the whole text (ignoring surrounding space and case), for exact names and labels.
 *
 * @param {string} text
 * @returns {RegExp}
 */
function exactly(text) {
  return new RegExp('^\\s*' + words(text) + '\\s*$', 'i');
}

/**
 * The source of a pattern for a text whose words may stand apart by any white space: a pattern of a locator tests the
 * element's whole text, where the site's markup can put two spaces or a line break between words.
 *
 * @param {string} text
 * @returns {string}
 */
function words(text) {
  return escapeRegExp(String(text).trim()).replace(/\s+/g, '\\s+');
}

/**
 * Collapse runs of white space and trim.
 *
 * @param {string} text
 * @returns {string}
 */
function tidy(text) {
  return String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ').trim();
}

/**
 * Run an action and rethrow its failure as a friendly error (action, target, cause and a hint) instead of
 * Playwright's raw timeout stack.
 *
 * @param {string} label
 * @param {string} target
 * @param {Function} fn
 * @param {string} hint
 */
async function actOrExplain(label, target, fn, hint) {
  try {
    return await fn();
  } catch (err) {
    if (err && err.stack === err.message && /Hint:/.test(err.message)) throw err;
    throw friendly({ action: label, target, cause: err, hint });
  }
}

/**
 * Wait until a locator has (or, with `notCase`, no longer has) a visible match and fail with a friendly error
 * otherwise: the wait and the assertion are one call, so content that arrives a moment late still passes.
 *
 * @param {import('playwright').Locator} locator
 * @param {string|null|undefined} notCase
 * @param {{label: string, hint: string, timeout: number}} options
 */
async function assertPresence(locator, notCase, { label, hint, timeout }) {
  try {
    await locator.first().waitFor({ state: notCase ? 'hidden' : 'visible', timeout });
  } catch {
    throw friendly({
      message: notCase ? `Expected not to see ${label}, but it is still on the page.` : `Expected to see ${label}, but it did not appear within ${timeout} ms.`,
      hint,
    });
  }
}

/**
 * Poll a reader until its value satisfies a test, and return the last value read, so a value that changes a moment
 * after the action (a status after a save) still passes: once a second, by default.
 *
 * @param {Function} read - async () => value
 * @param {Function} test - (value) => boolean
 * @param {number} timeout
 * @param {number} [every] - milliseconds between two reads
 * @returns {Promise<{ok: boolean, value: *}>}
 */
async function waitForValue(read, test, timeout, every = 1000) {
  const deadline = Date.now() + timeout;
  let value;
  for (;;) {
    try { value = await read(); } catch { value = undefined; }
    if (value !== undefined && test(value)) return { ok: true, value };
    if (Date.now() >= deadline) return { ok: false, value };
    await new Promise((resolve) => setTimeout(resolve, every));
  }
}

/**
 * The site root without a trailing slash.
 *
 * @param {object} world
 * @returns {string}
 */
function siteRoot(world) {
  return String(world.launchUrl).replace(/\/+$/, '');
}

/**
 * Join the site root and a path with exactly one slash. Absolute URLs pass through.
 *
 * @param {object} world
 * @param {string} url
 * @returns {string}
 */
function siteUrl(world, url) {
  if (!url) return siteRoot(world);
  if (/^https?:\/\//i.test(url)) return url;
  return siteRoot(world) + '/' + String(url).replace(/^\/+/, '');
}

/**
 * Open a page of the site and wait for it to settle; the answer of the page (its HTTP status) is kept for the steps
 * about a refusal.
 *
 * @param {object} world
 * @param {string} url
 */
async function open(world, url) {
  const response = await world.page.goto(siteUrl(world, url), { waitUntil: 'domcontentloaded', timeout: budget(world) * 2 });
  world.mantisbt = world.mantisbt || {};
  world.mantisbt.status = response ? response.status() : 0;
  await waitForPageLoad(world.page, (world.minWaitTime && world.minWaitTime.page) || 3000);
}

/**
 * A user of the `users` registry in cucumber.js (`worldParameters.users`): the username the site logs in with
 * (`username`), its password, and the real name the site shows (`name`).
 *
 * @param {object} world
 * @param {string} handle
 * @returns {{username: string, password: string, name: string}}
 */
function resolveUser(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const entry = users[handle];
  if (!entry) {
    throw friendly({
      message: `The account "${handle}" is not in the users registry. Known accounts: ${Object.keys(users).join(', ') || '(none)'}.`,
      hint: `Add it to worldParameters.users in cucumber.js: users: { ${handle}: { username: '${handle}', password: process.env.MANTISBT_${handle.toUpperCase()}_PASSWORD, name: '${handle}' } }. The account must exist on the site.`,
    });
  }
  if (!entry.password) {
    throw friendly({ message: `The account "${handle}" has no password in the users registry.`, hint: `Set MANTISBT_${handle.toUpperCase()}_PASSWORD, or the password in worldParameters.users of cucumber.js.` });
  }
  return { username: String(entry.username || handle), password: String(entry.password), name: String(entry.name || entry.username || handle) };
}

// ---------------------------------------------------------------------------
// The session: the site keeps it in its cookies
// ---------------------------------------------------------------------------

/**
 * The account of a client's session, as the site's REST API says it (GET /api/rest/users/me): { id, username, name }
 * or null, asked with the client's own cookies.
 *
 * @param {import('playwright').APIRequestContext} request
 * @param {string} root
 * @returns {Promise<{id: number, username: string, name: string}|null>}
 */
async function accountOf(request, root) {
  const r = await request.get(`${root}/api/rest/users/me`, { failOnStatusCode: false, ignoreHTTPSErrors: true, maxRedirects: 0 });
  if (r.status() !== 200) return null;
  let me = null;
  try { me = await r.json(); } catch { me = null; }
  return me && me.id ? { id: Number(me.id), username: String(me.name || ''), name: String(me.real_name || me.name || '') } : null;
}

/** The account of the browser's session, apart from its page: { id, username, name } or null. */
async function currentAccount(world) {
  return accountOf(world.context.request, siteRoot(world));
}

/** Whether the session is an account of the registry's, by its username or its real name. */
function sessionIs(world, account, user) {
  if (!account) return false;
  return account.username.toLowerCase() === user.username.toLowerCase() || account.name.toLowerCase() === user.name.toLowerCase();
}

/** The real name of the browser's session, or '' for none. */
async function currentUser(world) {
  const me = await currentAccount(world);
  return me ? me.name : '';
}

/** The browser forgets its session: its cookies. */
async function dropSession(world) {
  await world.context.clearCookies();
}

/**
 * Fill and submit the two forms of the login: the username, then the password, "Keep me logged in" left off (a
 * test's login leaves no long-lived cookie behind).
 */
async function submitLogin(world, username, password) {
  await open(world, '/login_page.php');
  const page = world.page;
  await page.locator('#login-form #username').waitFor({ state: 'visible', timeout: budget(world) });
  await page.locator('#login-form #username').fill(username);
  await page.locator('#login-form input[type="submit"]').click();
  await page.locator('#login-form #password').waitFor({ state: 'visible', timeout: budget(world) });
  await page.locator('#login-form #password').fill(password);
  const keep = page.locator('#remember-login');
  if (await keep.count() && await keep.isChecked()) await keep.uncheck({ force: true });
  await page.locator('#login-form input[type="submit"]').click();
  await page.waitForLoadState('domcontentloaded').catch(() => {});
}

/** What the login says, or '': its alert. */
async function loginSays(world) {
  return tidy(await world.page.locator('.alert-danger, .alert.alert-danger').first().innerText({ timeout: 1500 }).catch(() => ''));
}

const sessions = new Map();

/**
 * Sign in with an account of the users registry and make sure the session is that account's. An account that is
 * already signed in is kept; an account that signed in earlier in the run gets its session back (its cookies);
 * otherwise the account goes through the login forms.
 *
 * @param {object} world
 * @param {string} handle
 */
async function signInAs(world, handle) {
  const user = resolveUser(world, handle);
  const key = siteRoot(world) + '|' + handle;
  if (sessionIs(world, await currentAccount(world), user)) return;
  await dropSession(world);
  const saved = sessions.get(key);
  if (saved) {
    await world.context.addCookies(saved);
    if (sessionIs(world, await currentAccount(world), user)) return;
    sessions.delete(key);
    await dropSession(world);
  }
  await submitLogin(world, user.username, user.password);
  const result = await waitForValue(() => currentAccount(world), (me) => sessionIs(world, me, user), budget(world));
  if (!result.ok) {
    const said = await loginSays(world);
    throw friendly({
      message: `Logging in as "${handle}" (${user.username}) did not work${said ? `: the site says "${said}"` : `; the page is ${world.page.url()}`}.`,
      hint: 'Check the username and the password of this account in worldParameters.users of cucumber.js, and that the account exists on the site and is enabled.',
    });
  }
  sessions.set(key, await world.context.cookies());
}

// ---------------------------------------------------------------------------
// The site's own REST API, as the managing account
// ---------------------------------------------------------------------------

const apiContexts = new Map();

/**
 * The run's own client of the site's REST API, apart from the browser and its cookies, logged in as the managing
 * account (worldParameters.manager) through the site's own login, as a browser goes through it: the username page
 * gives the form's security token, the password page (posted the username) its own, and login.php sets the
 * session's cookies, which are the client's.
 *
 * @param {object} world
 * @returns {Promise<import('playwright').APIRequestContext>}
 */
async function apiContext(world) {
  const root = siteRoot(world);
  const handle = (world.parameters && world.parameters.manager) || 'manager';
  const user = resolveUser(world, handle);
  const key = root + '|' + handle;
  const known = apiContexts.get(key);
  if (known && sessionIs(world, await accountOf(known, root), user)) return known;
  if (known) { await known.dispose().catch(() => {}); apiContexts.delete(key); }
  const request = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const tokenOf = async (answer) => { const m = /name="login_token" value="([^"]+)"/.exec(await answer.text()); return m ? m[1] : ''; };
  const first = await request.get(`${root}/login_page.php`, { failOnStatusCode: false });
  const second = await request.post(`${root}/login_password_page.php`, { form: { username: user.username, login_token: await tokenOf(first) }, failOnStatusCode: false });
  await request.post(`${root}/login.php`, {
    form: { username: user.username, password: user.password, login_token: await tokenOf(second), return: 'my_view_page.php' },
    failOnStatusCode: false,
  });
  if (!sessionIs(world, await accountOf(request, root), user)) {
    await request.dispose().catch(() => {});
    throw friendly({
      message: `The managing account "${handle}" (${user.username}) could not log in to reach the site's REST API.`,
      hint: 'worldParameters.manager names an account of the users registry: the manager of the projects the features use; its password must be right and the account enabled.',
    });
  }
  apiContexts.set(key, request);
  return request;
}

/** The run's API clients, and their end. */
const managerContexts = {
  async dispose() {
    for (const c of apiContexts.values()) await c.dispose().catch(() => {});
    apiContexts.clear();
  },
};

/**
 * One call of the site's REST API (/api/rest/<route>) as the managing account: its answer, or a friendly error that
 * says what was asked.
 *
 * @param {object} world
 * @param {string} method - "GET", "POST", "PATCH", "DELETE"
 * @param {string} route - "issues/12"
 * @param {object|undefined} body
 * @param {string} what - what the call does, for the error ("make the issue …")
 * @returns {Promise<*>}
 */
async function api(world, method, route, body, what) {
  const request = await apiContext(world);
  const r = await request.fetch(`${siteRoot(world)}/api/rest/${route}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body !== undefined ? { data: JSON.stringify(body) } : {}),
    failOnStatusCode: false,
  });
  let answer = null;
  const text = await r.text();
  try { answer = text.trim() ? JSON.parse(text) : {}; } catch { answer = null; }
  if (r.status() < 200 || r.status() >= 300 || answer === null) {
    throw friendly({
      message: `Could not ${what}: the site answered ${r.status()}${answer && answer.message ? ` (${answer.message})` : ''}.`,
      hint: 'The managing account (worldParameters.manager) must manage the projects the features use.',
    });
  }
  return answer;
}

/** A project of the site by its name, as the managing account sees it: { id, name }. */
async function findProject(world, which) {
  const wanted = String(which || (world.mantisbt && world.mantisbt.project) || (world.parameters && world.parameters.project) || '').trim();
  const data = await api(world, 'GET', 'projects', undefined, 'read the projects');
  const flat = [];
  const walk = (list) => (Array.isArray(list) ? list : []).forEach((p) => { flat.push(p); walk(p.subProjects); });
  walk(data && data.projects);
  const hit = flat.find((p) => exactly(wanted).test(String(p.name)));
  if (!hit) {
    throw friendly({ message: `No project "${wanted}" the managing account has.`, hint: 'Name the project by its name, as the site lists it ("Webship site").' });
  }
  return { id: Number(hit.id), name: String(hit.name) };
}

/** The issues of a project with this summary, in any status. */
async function findIssues(world, project, summary) {
  const data = await api(world, 'GET', `issues?project_id=${project.id}&page_size=250&page=1`, undefined, `read the issues of ${project.name}`);
  return (Array.isArray(data && data.issues) ? data.issues : []).filter((i) => exactly(summary).test(String(i.summary)));
}

/** An issue by its summary or its number ("#12", "0000012"), in a project (the scenario's, else the default one). */
async function issueNamed(world, which, projectName) {
  const project = await findProject(world, projectName);
  const number = /^#?0*([1-9][0-9]{0,9})$/.exec(String(which).trim());
  if (number) {
    const data = await api(world, 'GET', `issues/${number[1]}`, undefined, `read the issue #${number[1]}`).catch(() => null);
    const i = data && Array.isArray(data.issues) ? data.issues[0] : null;
    if (i && Number(i.project && i.project.id) === project.id) return { ...i, project };
  }
  const list = await findIssues(world, project, which);
  if (!list.length) {
    throw friendly({ message: `No issue "${which}" in ${project.name}.`, hint: 'Name an issue by its summary or by its number ("#1"); a scenario makes its own with Given there is an issue "Webship test …".' });
  }
  return { ...list[0], project };
}

/** An issue a scenario made goes after it. */
function remember(world, id) {
  world.mantisbt = world.mantisbt || {};
  world.mantisbt.made = world.mantisbt.made || new Set();
  world.mantisbt.made.add(String(id));
}

/** Remove an issue for good, as the managing account: the site's own removal, with its notes, files, tags and history. */
async function removeIssue(world, id) {
  await api(world, 'DELETE', `issues/${Number(id)}`, undefined, `remove the issue #${id}`);
}

/** Make an issue in a project, as the managing account (in its category General); it goes after the scenario. */
async function makeIssue(world, project, summary) {
  const data = await api(world, 'POST', 'issues', {
    summary, description: `${summary}: made by a test scenario.`, project: { id: project.id }, category: { name: 'General' },
  }, `make the issue "${summary}" in ${project.name}`);
  const id = data && data.issue && data.issue.id;
  if (!(Number(id) > 0)) throw friendly({ message: `The issue "${summary}" was not made in ${project.name}.`, hint: 'The managing account must be able to report in the project.' });
  remember(world, id);
  return { ...data.issue, project };
}

/** The issue the scenario opened, as the site has it now (with its notes, tags, files and relationships). */
async function issueNow(world) {
  const id = world.mantisbt && world.mantisbt.issue;
  if (!id) throw friendly({ message: 'No issue is open.', hint: 'Open one first: When I open the issue "…".' });
  const data = await api(world, 'GET', `issues/${Number(id)}`, undefined, `read the issue #${id}`);
  return data && Array.isArray(data.issues) ? data.issues[0] : null;
}

/** Open an issue on its own page (view.php) and wait for its summary. */
async function openIssue(world, issue) {
  world.mantisbt = world.mantisbt || {};
  world.mantisbt.issue = String(issue.id);
  world.mantisbt.summary = String(issue.summary);
  world.mantisbt.project = issue.project ? issue.project.name : world.mantisbt.project;
  await open(world, `/view.php?id=${issue.id}`);
  await actOrExplain('open the issue', `#${issue.id}`, async () => {
    await world.page.locator('td.bug-summary').filter({ hasText: new RegExp(words(issue.summary)) }).first().waitFor({ state: 'visible', timeout: budget(world) });
  }, 'The issue\'s page did not show its summary: the account must be able to view the project of the issue.');
}

/**
 * A field of the open issue's page ("Status", "Resolution", "Assigned To", "Reporter", "Category", "Priority",
 * "Severity"): its text, or ''. The page sets each field's value in a cell of its own class.
 *
 * @param {object} world
 * @param {string} field
 * @returns {Promise<string>}
 */
async function fieldOf(world, field) {
  const cells = {
    status: 'td.bug-status', resolution: 'td.bug-resolution', 'assigned to': 'td.bug-assigned-to', reporter: 'td.bug-reporter',
    category: 'td.bug-category', priority: 'td.bug-priority', severity: 'td.bug-severity', summary: 'td.bug-summary',
  };
  const css = cells[String(field).toLowerCase()];
  if (!css) throw friendly({ message: `The issue's page has no field "${field}" this pack reads.`, hint: `The fields: ${Object.keys(cells).join(', ')}.` });
  return tidy(await world.page.locator(css).first().innerText({ timeout: 2000 }).catch(() => ''));
}

module.exports = {
  budget,
  escapeRegExp,
  exactly,
  words,
  tidy,
  actOrExplain,
  assertPresence,
  waitForValue,
  siteRoot,
  siteUrl,
  open,
  resolveUser,
  accountOf,
  currentAccount,
  sessionIs,
  currentUser,
  dropSession,
  submitLogin,
  loginSays,
  signInAs,
  apiContext,
  managerContexts,
  api,
  findProject,
  findIssues,
  issueNamed,
  remember,
  removeIssue,
  makeIssue,
  issueNow,
  openIssue,
  fieldOf,
  friendly,
  smartSettle,
  playwright,
};
