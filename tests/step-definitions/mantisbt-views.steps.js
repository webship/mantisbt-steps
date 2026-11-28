'use strict';

// The views of a project's issues: the issue list (View Issues) and its search, My View's boxes, the change log and
// the roadmap of its versions.
//
// View Issues lists the issues of the current project, the newest updated first, without the closed ones by default;
// its search box filters it by text. The site keeps each account's filter for its next visit, so opening the list
// starts from its default filter (the filter's Reset). My View shows boxes (Assigned to Me, Unassigned, Reported by Me, Resolved, Recently
// Modified, Monitored by Me). The change log lists, under each released version, the issues fixed in it; the roadmap,
// under each version, the issues that target it.

const { When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const h = require('./mantisbt-helpers');

/** The project of a step: the one it names, else the scenario's, else the default one; made the current one. */
async function current(world, name) {
  const project = await h.findProject(world, name || (world.mantisbt && world.mantisbt.project));
  world.mantisbt = world.mantisbt || {};
  world.mantisbt.project = project.name;
  return project;
}

/**
 * Open the issue list (View Issues) of a project (the scenario's, else the default one).
 *
 * Example #1: When I open the issue list of the project "Webship site"
 * Example #2: When open the issue list
 * Example #3: And I open the issue list of the project "Webship site"
 * Example #4: And open the issue list
 * Example #5: When we open the issue list of the project "Webship site"
 */
When(/^(I |we )*open the issue list(?: of the project "([^"]*)")?$/, async function (_who, name) {
  const project = await current(this, name);
  await h.open(this, `/set_project.php?project_id=${project.id}`);
  // The filter's Reset: the list as the site lists it by default, whatever the account searched before.
  await h.open(this, '/view_all_set.php?type=0');
  if (!/view_all_bug_page\.php/.test(this.page.url())) await h.open(this, '/view_all_bug_page.php');
  await h.assertPresence(this.page.locator('#buglist'), null, { label: 'the issue list', hint: 'View Issues lists the issues of the current project.', timeout: h.budget(this) });
});

/**
 * Search the open issue list for words (its search box): the list keeps the issues that have them.
 *
 * Example #1: When I search the issue list for "username"
 * Example #2: When search the issue list for "export"
 * Example #3: And I search the issue list for "username"
 * Example #4: And search the issue list for "Webship test"
 * Example #5: When we search the issue list for "upload"
 */
When(/^(I |we )*search the issue list for "([^"]*)"$/, async function (_who, words) {
  const page = this.page;
  await h.actOrExplain('search the issue list', words, async () => {
    const box = page.locator('#filter input[name="search"], input[name="search"]').first();
    await box.fill(words);
    await box.press('Enter');
    await page.waitForLoadState('domcontentloaded');
    await page.locator('#buglist').waitFor({ state: 'visible', timeout: h.budget(this) });
  }, 'View Issues has a search box above its list.');
});

/**
 * The open issue list shows (or does not show) an issue with this summary.
 *
 * Example #1: Then the issue list should show "The login page does not keep the username"
 * Example #2: Then the issue list should not show "The upload error page has no way back"
 * Example #3: And the issue list should show "Webship test login"
 * Example #4: And the issue list should not show "Exported reports have no date"
 * Example #5: Then the issue list should show "Exported reports have no date"
 */
Then(/^the issue list should (not )?show "([^"]*)"$/, async function (notCase, summary) {
  const row = this.page.locator('#buglist tbody tr').filter({ has: this.page.locator('td.column-summary', { hasText: h.exactly(summary) }) });
  await h.assertPresence(row, notCase, {
    label: `the issue "${summary}" in the issue list`,
    hint: 'View Issues lists the issues of the current project without the closed ones, unless its filter says otherwise.',
    timeout: h.budget(this),
  });
});

/**
 * My View's box shows (or does not show) an issue with this summary: "Assigned to Me", "Unassigned", "Reported by Me",
 * "Resolved", "Recently Modified", "Monitored by Me".
 *
 * Example #1: Then My View should list "The login page does not keep the username" in "Assigned to Me"
 * Example #2: Then My View should not list "Exported reports have no date" in "Assigned to Me"
 * Example #3: And My View should list "Webship test login" in "Reported by Me"
 * Example #4: And My View should list "Exported reports have no date" in "Unassigned"
 * Example #5: Then My View should list "Attachments larger than 2 MB fail" in "Resolved"
 */
Then(/^My View should (not )?list "([^"]*)" in "([^"]*)"$/, async function (notCase, summary, box) {
  const page = this.page;
  if (!/my_view_page\.php/.test(page.url())) await h.open(this, '/my_view_page.php');
  // A box's title starts with its name and goes on with what it counts: "Assigned to Me (Unresolved)1 - 1 / 1".
  const widget = page.locator('.widget-box').filter({ has: page.locator('.widget-title', { hasText: new RegExp(`^\\s*${h.words(box)}`, 'i') }) }).first();
  await h.assertPresence(widget, null, { label: `My View's box "${box}"`, hint: 'My View\'s boxes: Assigned to Me, Unassigned, Reported by Me, Resolved, Recently Modified, Monitored by Me.', timeout: h.budget(this) });
  await h.assertPresence(widget.locator('a, span, td').filter({ hasText: new RegExp(h.words(summary)) }), notCase, {
    label: `"${summary}" in My View's "${box}"`, hint: 'A box lists the issues of the current project that it is about.', timeout: h.budget(this),
  });
});

/**
 * The change log (or the roadmap) of a version lists (or does not list) an issue with this summary: the change log
 * lists under a released version the issues fixed in it; the roadmap, under a version, those that target it.
 *
 * Example #1: Then the change log of the version "1.0" should list "Attachments larger than 2 MB fail"
 * Example #2: Then the roadmap of the version "1.1" should list "The login page does not keep the username"
 * Example #3: And the change log of the version "1.0" should not list "Exported reports have no date"
 * Example #4: And the roadmap of the version "1.0" should list "The upload error page has no way back"
 * Example #5: Then the change log of the version "1.0" should list "The upload error page has no way back"
 */
Then(/^the (change log|roadmap) of the version "([^"]*)" should (not )?list "([^"]*)"$/, async function (view, version, notCase, summary) {
  const project = await current(this, null);
  await h.open(this, `/${view === 'change log' ? 'changelog_page.php' : 'roadmap_page.php'}?project_id=${project.id}`);
  const block = this.page.locator('.widget-box').filter({ has: this.page.locator('.widget-title, h4', { hasText: new RegExp(`(^|\\s|-)${h.escapeRegExp(version)}(\\s|$|\\()`) }) }).first();
  if (!notCase) {
    await h.assertPresence(block, null, { label: `the version "${version}" in the ${view}`, hint: view === 'change log' ? 'The change log shows the released versions that have fixed issues.' : 'The roadmap shows the versions that issues target.', timeout: h.budget(this) });
  }
  if (!(await block.count())) {
    if (notCase) return;
  }
  await h.assertPresence(block.locator('li, a, span').filter({ hasText: new RegExp(h.words(summary)) }), notCase, {
    label: `"${summary}" under the version "${version}" of the ${view}`,
    hint: view === 'change log' ? 'An issue is in the change log of the version it was fixed in, once it is resolved or closed.' : 'An issue is in the roadmap of the version it targets.',
    timeout: h.budget(this),
  });
});

/**
 * The current project's Summary page (a manager and above) counts at least this many issues in a status: the column
 * "total" of the status's row in its table "By Status".
 *
 * Example #1: Then the summary should count at least 1 issue "resolved"
 * Example #2: Then the summary should count at least 2 issues "new"
 * Example #3: And the summary should count at least 1 issue "closed"
 * Example #4: And the summary should count at least 1 issue "assigned"
 * Example #5: Then the summary should count at least 1 issue "acknowledged"
 */
Then(/^the summary should count at least (\d+) issues? "([^"]*)"$/, async function (count, status) {
  const page = this.page;
  await current(this, null);
  await h.open(this, '/summary_page.php');
  // The table "By Status": a row a status, its columns named in its first row (open, resolved, closed, total, ratios).
  const table = page.locator('table').filter({ has: page.locator('th', { hasText: h.exactly('By Status') }) }).first();
  await h.assertPresence(table, null, {
    label: 'the summary\'s table "By Status"', hint: 'The Summary page counts the issues of the current project by status, for a manager and above.', timeout: h.budget(this),
  });
  const columns = (await table.locator('tr').first().locator('th, td').allInnerTexts()).map((c) => h.tidy(c).toLowerCase());
  const total = columns.indexOf('total');
  const row = table.locator('tr').filter({ has: page.locator('td:first-child', { hasText: h.exactly(status) }) }).first();
  await h.assertPresence(row, null, { label: `the status "${status}" in the summary`, hint: 'The summary has a row for a status once an issue of the project has it.', timeout: h.budget(this) });
  const cells = (await row.locator('td').allInnerTexts()).map((c) => h.tidy(c));
  const counted = Number(String(cells[total] || '').replace(/[^0-9]/g, '')) || 0;
  if (counted < Number(count)) throw friendly({ message: `Expected at least ${count} issue(s) "${status}" in the summary, but it counts ${counted}.`, hint: 'The Summary page counts the issues of the current project; a closed issue counts under "closed" only.' });
});
