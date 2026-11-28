'use strict';

// Logging in and out, the session's account, the current project, and a page an account may not open.
//
// The site logs in on two forms: the username (login_page.php), then the password (login_password_page.php); it
// keeps the session in its cookies, and logs out from its user menu (the person's name, top right). The session's
// account is the one its REST API names (GET /api/rest/users/me), read with the browser's own cookies, so a step never
// guesses it from the page. The current project is the one the project menu shows; an account below a page's access
// level is refused it with the site's "Access Denied".

const { Given, When, Then, After, AfterAll } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const h = require('./mantisbt-helpers');

/**
 * Log in as an account of the users registry (cucumber.js, worldParameters.users), or keep its session when it is the
 * browser's already.
 *
 * Example #1: Given I am a logged in user with the "developer" user
 * Example #2: Given we are a logged in user with the "manager" user
 * Example #3: And I am a logged in user with the "reporter" user
 * Example #4: And we are a logged in user with the "viewer" user
 * Example #5: Given we are a logged in user with the "updater" user
 */
Given(/^(I am|we are) a logged in user with the "([^"]*)" user$/, async function (_who, handle) {
  await h.signInAs(this, handle);
});

/**
 * Log in through the forms as an account of the users registry: a new session, whatever the browser held.
 *
 * Example #1: When I log in with the "developer" user
 * Example #2: When log in with the "viewer" user
 * Example #3: And I log in with the "reporter" user
 * Example #4: And log in with the "manager" user
 * Example #5: When we log in with the "updater" user
 */
When(/^(I |we )*log in with the "([^"]*)" user$/, async function (_who, handle) {
  const user = h.resolveUser(this, handle);
  await h.dropSession(this);
  await h.submitLogin(this, user.username, user.password);
  const result = await h.waitForValue(() => h.currentAccount(this), (me) => h.sessionIs(this, me, user), h.budget(this));
  if (!result.ok) {
    const said = await h.loginSays(this);
    throw friendly({ message: `Logging in as "${handle}" (${user.username}) did not work${said ? `: the site says "${said}"` : ''}.`, hint: 'Check the account\'s username and password in worldParameters.users of cucumber.js, and that the account is enabled.' });
  }
});

/**
 * Log in through the forms with a username and a password that need not be right: the step asserts nothing, a
 * refusal is read by the steps after it.
 *
 * Example #1: When I log in as "developer" with the password "not-the-right-password"
 * Example #2: When log in as "nobody" with the password "dD.123123ddd"
 * Example #3: And I log in as "reporter" with the password "not-the-right-password"
 * Example #4: And log in as "nobody" with the password "dD.123123ddd"
 * Example #5: When we log in as "developer" with the password "not-the-right-password"
 */
When(/^(I |we )*log in as "([^"]*)" with the password "([^"]*)"$/, async function (_who, username, password) {
  await h.dropSession(this);
  await h.submitLogin(this, username, password);
});

/**
 * Start with no session: the browser forgets its cookies.
 *
 * Example #1: Given I am not logged in
 * Example #2: Given we are not logged in
 * Example #3: And I am not logged in
 * Example #4: And we are not logged in
 * Example #5: Given I am not logged in
 */
Given(/^(I am|we are) not logged in$/, async function (_who) {
  await h.dropSession(this);
});

/**
 * Log out from the user menu (the person's name, top right): its Logout.
 *
 * Example #1: When I log out
 * Example #2: When log out
 * Example #3: And I log out
 * Example #4: And log out
 * Example #5: When we log out
 */
When(/^(I |we )*log out$/, async function (_who) {
  const page = this.page;
  if (!/my_view_page|view_all_bug_page|view\.php|account_page/.test(page.url())) await h.open(this, '/my_view_page.php');
  await h.actOrExplain('log out', 'the user menu', async () => {
    await page.locator('#navbar-container .user-menu, #navbar-container li.grey > a.dropdown-toggle').first().click({ timeout: h.budget(this) });
    await page.locator('a[href$="logout_page.php"]').first().click({ timeout: h.budget(this) });
    await page.waitForLoadState('domcontentloaded').catch(() => {});
  }, 'Logging out is the user menu\'s (the person\'s name, top right) "Logout".');
  const result = await h.waitForValue(() => h.currentAccount(this).then((me) => me || false), (me) => me === false, h.budget(this));
  if (!result.ok) throw friendly({ message: 'Logging out did not end the session.', hint: 'The site still answers for an account after its Logout.' });
});

/**
 * The session is this account's: its real name ("Developer Test") or its username.
 *
 * Example #1: Then I should be logged in as "Developer Test"
 * Example #2: Then should be logged in as "reporter"
 * Example #3: And I should be logged in as "Manager Test"
 * Example #4: And should be logged in as "viewer"
 * Example #5: Then we should be logged in as "Updater Test"
 */
Then(/^(I |we )*should be logged in as "([^"]*)"$/, async function (_who, who) {
  const wanted = String(who).toLowerCase();
  const result = await h.waitForValue(() => h.currentAccount(this), (me) => !!me && (me.name.toLowerCase() === wanted || me.username.toLowerCase() === wanted), h.budget(this));
  if (!result.ok) {
    throw friendly({ message: `Expected to be logged in as "${who}", but the session is ${result.value ? `"${result.value.name}" (${result.value.username})` : 'nobody\'s'}.`, hint: 'The session\'s account is the one the site\'s REST API names for the browser\'s cookies.' });
  }
});

/**
 * There is no session: the site answers no account for the browser's cookies.
 *
 * Example #1: Then I should not be logged in
 * Example #2: Then should not be logged in
 * Example #3: And I should not be logged in
 * Example #4: And should not be logged in
 * Example #5: Then we should not be logged in
 */
Then(/^(I |we )*should not be logged in$/, async function (_who) {
  const me = await h.currentAccount(this);
  if (me) throw friendly({ message: `Expected no session, but the site answers for "${me.name}" (${me.username}).`, hint: 'A refused login leaves no session; Logout ends one.' });
});

/**
 * The login was refused with the site's message.
 *
 * Example #1: Then the login should be refused with "Your account may be disabled or blocked"
 * Example #2: Then the login should be refused with "the username/password you entered is incorrect"
 * Example #3: And the login should be refused with "Your account may be disabled or blocked"
 * Example #4: And the login should be refused with "incorrect"
 * Example #5: Then the login should be refused with "disabled or blocked"
 */
Then(/^the login should be refused with "([^"]*)"$/, async function (message) {
  await h.assertPresence(this.page.locator('.alert-danger').filter({ hasText: new RegExp(h.words(message), 'i') }), null, {
    label: `the login's message "${message}"`,
    hint: 'A refused login comes back to the login page with an alert: "Your account may be disabled or blocked or the username/password you entered is incorrect."',
    timeout: h.budget(this),
  });
  const me = await h.currentAccount(this);
  if (me) throw friendly({ message: `The login was refused, but the site answers for "${me.name}".`, hint: 'A refused login leaves no session.' });
});

/**
 * Make a project the current one (set_project.php, as the project menu does), and wait for the site to hold it: its
 * cookie. With one project the site shows no project menu.
 *
 * Example #1: When I open the project "Webship site"
 * Example #2: When open the project "Webship site"
 * Example #3: And I open the project "Webship site"
 * Example #4: And open the project "Webship site"
 * Example #5: When we open the project "Webship site"
 */
When(/^(I |we )*open the project "([^"]*)"$/, async function (_who, name) {
  const project = await h.findProject(this, name);
  this.mantisbt = this.mantisbt || {};
  this.mantisbt.project = project.name;
  await h.open(this, `/set_project.php?project_id=${project.id}`);
  const held = await h.waitForValue(async () => {
    const c = (await this.context.cookies()).find((k) => k.name === 'MANTIS_PROJECT_COOKIE');
    return c ? c.value : '';
  }, (v) => v === String(project.id), h.budget(this), 500);
  if (!held.ok) throw friendly({ message: `The project "${project.name}" did not become the current one (the site holds ${held.value || 'none'}).`, hint: 'An account the project does not have cannot choose it.' });
});

/**
 * A page the account may not open: the site answers it with its "Access Denied".
 *
 * Example #1: Then I should be refused the page "/manage_overview_page.php"
 * Example #2: Then should be refused the page "/bug_report_page.php"
 * Example #3: And I should be refused the page "/manage_user_page.php"
 * Example #4: And should be refused the page "/manage_user_page.php"
 * Example #5: Then we should be refused the page "/manage_overview_page.php"
 */
Then(/^(I |we )*should be refused the page "([^"]*)"$/, async function (_who, url) {
  await h.open(this, url);
  await h.assertPresence(this.page.locator('.alert-danger, p.center').filter({ hasText: /Access Denied/i }), null, {
    label: `the site's "Access Denied" for ${url}`,
    hint: 'The site answers a page the account\'s access level does not reach with "Access Denied." (and a link back).',
    timeout: h.budget(this),
  });
});

// A scenario's issues go after it, as the managing account, so a run leaves the site as it found it.
After(async function () {
  const made = this.mantisbt && this.mantisbt.made;
  if (!made || !made.size) return;
  for (const id of made) {
    await h.removeIssue(this, id).catch((e) => console.warn(`[mantisbt-steps] the issue ${id} the scenario made could not be removed: ${h.tidy(e && e.message).slice(0, 300)}`));
  }
  made.clear();
});

// The run's API clients end with it.
AfterAll(async function () {
  await h.managerContexts.dispose();
});
