'use strict';

// One issue: made or looked up, opened on its own page (view.php?id=<number>), and what a person does with it there:
// a note, a status (and the resolution of a resolved or closed one), an assignee, a tag, a file, a relationship, a
// monitor; and what the page and the site's REST API then say about it.
//
// The issue's page shows its fields in a table (Status, Resolution, Assigned To, Reporter, Category…), its notes,
// tags, files and relationships below. "Change Status To:" opens the status page of the issue, which takes a note,
// an assignee and, for resolved and closed, a resolution. The test content a scenario makes ("Webship test …") goes
// after it, as the managing account, with the site's own removal.

const fs = require('fs');
const path = require('path');
const { Given, When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const h = require('./mantisbt-helpers');

/**
 * There is an issue with this summary in the project (the default one when none is named): one is made, as the
 * managing account, in the category General, when there is none; one the scenario made goes after it.
 *
 * Example #1: Given there is an issue "Webship test login" in the project "Webship site"
 * Example #2: Given there is an issue "Webship test export"
 * Example #3: And there is an issue "Webship test login" in the project "Webship site"
 * Example #4: And there is an issue "Webship test export"
 * Example #5: Given there is an issue "Webship test notes" in the project "Webship site"
 */
Given(/^there is an issue "([^"]*)"(?: in the project "([^"]*)")?$/, async function (summary, projectName) {
  const project = await h.findProject(this, projectName);
  const found = await h.findIssues(this, project, summary);
  const issue = found.length ? { ...found[0], project } : await h.makeIssue(this, project, summary);
  this.mantisbt = this.mantisbt || {};
  this.mantisbt.lastIssue = issue;
  this.mantisbt.project = project.name;
});

/**
 * There is no issue with this summary in the project: one that is there is removed for good, as the managing account.
 *
 * Example #1: Given there is no issue "Webship test login" in the project "Webship site"
 * Example #2: Given there is no issue "Webship test export"
 * Example #3: And there is no issue "Webship test login" in the project "Webship site"
 * Example #4: And there is no issue "Webship test export"
 * Example #5: Given there is no issue "Webship test notes" in the project "Webship site"
 */
Given(/^there is no issue "([^"]*)"(?: in the project "([^"]*)")?$/, async function (summary, projectName) {
  const project = await h.findProject(this, projectName);
  for (const i of await h.findIssues(this, project, summary)) await h.removeIssue(this, i.id);
});

/**
 * Report an issue through the site's Report Issue page, in a category (General when none is named): its summary and
 * a description. The issue goes after the scenario; the issue's page opens.
 *
 * Example #1: When I report the issue "Webship test report"
 * Example #2: When report the issue "Webship test report" in the category "Interface"
 * Example #3: And I report the issue "Webship test report"
 * Example #4: And report the issue "Webship test report" in the category "Back end"
 * Example #5: When we report the issue "Webship test report"
 */
When(/^(I |we )*report the issue "([^"]*)"(?: in the category "([^"]*)")?$/, async function (_who, summary, category) {
  const project = await h.findProject(this, this.mantisbt && this.mantisbt.project);
  await h.open(this, `/set_project.php?project_id=${project.id}&ref=bug_report_page.php`);
  const page = this.page;
  if (!/bug_report_page\.php/.test(page.url())) await h.open(this, '/bug_report_page.php');
  await h.actOrExplain('report the issue', summary, async () => {
    const select = page.locator('select[name="category_id"]');
    const options = await select.locator('option').allInnerTexts();
    const wanted = category || 'General';
    const label = options.find((o) => new RegExp(`(^|\\]\\s*)${h.words(wanted)}\\s*$`, 'i').test(o.trim()));
    if (!label) throw new Error(`no category "${wanted}" (the page offers ${options.map((o) => o.trim()).join(', ')})`);
    await select.selectOption({ label });
    await page.locator('input[name="summary"]').fill(summary);
    await page.locator('textarea[name="description"]').fill(`${summary}: reported by a test scenario.`);
    await page.locator('#report_bug_form input[type="submit"], form[action="bug_report.php"] input[type="submit"]').first().click();
    await page.waitForURL(/view\.php\?id=\d+/, { timeout: h.budget(this) });
  }, 'The Report Issue page takes a category, a summary and a description; an account must be able to report in the project (a reporter and above).');
  const id = /view\.php\?id=(\d+)/.exec(page.url())[1];
  h.remember(this, id);
  await h.openIssue(this, { id, summary, project });
});

/**
 * Open an issue on its own page, by its summary or its number ("#1"), in the scenario's project (else the default one).
 *
 * Example #1: When I open the issue "The login page does not keep the username"
 * Example #2: When open the issue "#1"
 * Example #3: And I open the issue "Webship test login"
 * Example #4: And open the issue "0000003"
 * Example #5: When we open the issue "Exported reports have no date"
 */
When(/^(I |we )*open the issue "([^"]*)"$/, async function (_who, which) {
  const issue = await h.issueNamed(this, which, this.mantisbt && this.mantisbt.project);
  await h.openIssue(this, issue);
});

/**
 * Add a note to the open issue, from its page's Add Note.
 *
 * Example #1: When I add the note "Checked on the test site" to the issue
 * Example #2: When add the note "Reproduced on the second try" to the issue
 * Example #3: And I add the note "Checked on the test site" to the issue
 * Example #4: And add the note "Reproduced on the second try" to the issue
 * Example #5: When we add the note "Checked on the test site" to the issue
 */
When(/^(I |we )*add the note "([^"]*)" to the issue$/, async function (_who, text) {
  const page = this.page;
  await h.actOrExplain('add the note', text, async () => {
    await page.locator('textarea[name="bugnote_text"]').fill(text);
    await page.locator('form[action="bugnote_add.php"] input[type="submit"]').first().click();
    await page.waitForLoadState('domcontentloaded');
  }, 'The issue\'s page has Add Note for an account that may add notes (a reporter and above).');
  await h.openIssue(this, { id: this.mantisbt.issue, summary: this.mantisbt.summary, project: { name: this.mantisbt.project } });
});

/**
 * The open issue shows a note with this text, by this person when one is named: their username or their real name (the
 * site's REST API says who wrote it; the page shows the username unless the site shows real names).
 *
 * Example #1: Then the issue should show the note "Checked on the test site"
 * Example #2: Then the issue should show the note "Checked on the test site" by "developer"
 * Example #3: And the issue should show the note "Reproduced on the second try"
 * Example #4: And the issue should show the note "Reproduced on the second try" by "Reporter Test"
 * Example #5: Then the issue should show the note "Fixed with a larger upload limit." by "developer"
 */
Then(/^the issue should show the note "([^"]*)"(?: by "([^"]*)")?$/, async function (text, by) {
  const note = this.page.locator('#bugnotes tr.bugnote').filter({ hasText: new RegExp(h.words(text)) });
  await h.assertPresence(note, null, { label: `the note "${text}"`, hint: 'The notes are listed under the issue\'s fields, the oldest first.', timeout: h.budget(this) });
  if (by) {
    // Who wrote it, as the site's REST API says: the note's account, its username and its real name.
    const now = await h.issueNow(this);
    const notes = (now && Array.isArray(now.notes) ? now.notes : []).filter((n) => new RegExp(h.words(text)).test(String(n.text || '')));
    const authors = notes.map((n) => n.reporter || {}).map((r) => [String(r.name || ''), String(r.real_name || '')]);
    const author = authors.map((a) => a.filter(Boolean).join(' / ')).join(', ') || 'nobody the site names';
    if (!authors.some((a) => a.some((n) => n && h.exactly(by).test(n)))) throw friendly({ message: `Expected the note "${text}" by "${by}", but it is by ${author.slice(0, 160)}.`, hint: 'A note\'s author is the account that wrote it: its username, or its real name.' });
  }
});

/**
 * Change the status of the open issue from its page's "Change Status To:": resolved and closed take the resolution
 * "fixed" (or the one a later step sets).
 *
 * Example #1: When I change the status of the issue to "acknowledged"
 * Example #2: When change the status of the issue to "resolved"
 * Example #3: And I change the status of the issue to "assigned"
 * Example #4: And change the status of the issue to "closed"
 * Example #5: When we change the status of the issue to "confirmed"
 */
When(/^(I |we )*change the status of the issue to "([^"]*)"$/, async function (_who, status) {
  await changeStatus(this, status, /^(resolved|closed)$/i.test(status) ? 'fixed' : null);
});

/**
 * Resolve the open issue with a resolution ("fixed", "unable to reproduce", "not fixable", "duplicate", "no change
 * required", "suspended", "won't fix").
 *
 * Example #1: When I resolve the issue as "fixed"
 * Example #2: When resolve the issue as "unable to reproduce"
 * Example #3: And I resolve the issue as "fixed"
 * Example #4: And resolve the issue as "no change required"
 * Example #5: When we resolve the issue as "fixed"
 */
When(/^(I |we )*resolve the issue as "([^"]*)"$/, async function (_who, resolution) {
  await changeStatus(this, 'resolved', resolution);
});

/**
 * "Change Status To:" on the issue's page, then the status page's button, with a resolution when one is given. A
 * resolved issue has no list: closing it is its Close button.
 */
async function changeStatus(world, status, resolution) {
  const page = world.page;
  await h.actOrExplain('change the status', `to "${status}"`, async () => {
    const select = page.locator('form[action="bug_change_status_page.php"] select[name="new_status"]');
    const options = (await select.count()) ? await select.locator('option').allInnerTexts() : [];
    const label = options.find((o) => h.exactly(status).test(o));
    const close = page.locator('form[action="bug_change_status_page.php"] input[type="submit"][value="Close"]');
    if (label) {
      await select.selectOption({ label });
      await page.locator('form[action="bug_change_status_page.php"]').filter({ has: page.locator('select[name="new_status"]') }).locator('input[type="submit"]').first().click();
    } else if (/^closed$/i.test(status) && await close.count()) {
      await close.first().click();
    } else {
      throw new Error(`the issue may not go to "${status}" (it offers ${options.length ? options.map((o) => o.trim()).join(', ') : 'no status list'})`);
    }
    await page.waitForURL(/bug_change_status_page\.php/, { timeout: h.budget(world) });
    if (resolution) {
      const res = page.locator('select[name="resolution"]');
      if (await res.count()) {
        const resolutions = await res.locator('option').allInnerTexts();
        const r = resolutions.find((o) => h.exactly(resolution).test(o));
        if (!r) throw new Error(`no resolution "${resolution}" (the page offers ${resolutions.map((o) => o.trim()).join(', ')})`);
        await res.selectOption({ label: r });
      }
    }
    await page.locator('form[action="bug_update.php"] input[type="submit"]').first().click();
    await page.waitForURL(/view\.php\?id=\d+/, { timeout: h.budget(world) });
  }, 'The issue\'s page has "Change Status To:" for an account that may change its status (a developer and above); a resolved issue has its Close button instead.');
  await h.openIssue(world, { id: world.mantisbt.issue, summary: world.mantisbt.summary, project: { name: world.mantisbt.project } });
}

/**
 * Close the open issue (its "Change Status To:" closed, or its Close button once it is resolved; the resolution fixed),
 * or reopen it (its Reopen, to feedback).
 *
 * Example #1: When I close the issue
 * Example #2: When reopen the issue
 * Example #3: And I close the issue
 * Example #4: And reopen the issue
 * Example #5: When we close the issue
 */
When(/^(I |we )*(close|reopen) the issue$/, async function (_who, what) {
  if (what === 'close') { await changeStatus(this, 'closed', 'fixed'); return; }
  const page = this.page;
  await h.actOrExplain('reopen the issue', `#${this.mantisbt.issue}`, async () => {
    await page.locator('form[action="bug_change_status_page.php"] input[type="submit"][value="Reopen"]').first().click();
    await page.waitForURL(/bug_change_status_page\.php/, { timeout: h.budget(this) });
    await page.locator('form[action="bug_update.php"] input[type="submit"]').first().click();
    await page.waitForURL(/view\.php\?id=\d+/, { timeout: h.budget(this) });
  }, 'A resolved or closed issue has Reopen on its page for a developer and above, and for the account that reported it.');
  await h.openIssue(this, { id: this.mantisbt.issue, summary: this.mantisbt.summary, project: { name: this.mantisbt.project } });
});

/**
 * The open issue has this status, and this resolution when one is named, on its page and in the site's REST API.
 *
 * Example #1: Then the issue should have the status "resolved"
 * Example #2: Then the issue should have the status "resolved" and the resolution "fixed"
 * Example #3: And the issue should have the status "acknowledged"
 * Example #4: And the issue should have the status "closed" and the resolution "fixed"
 * Example #5: Then the issue should have the status "new"
 */
Then(/^the issue should have the status "([^"]*)"(?: and the resolution "([^"]*)")?$/, async function (status, resolution) {
  const shown = await h.fieldOf(this, 'Status');
  if (!h.exactly(status).test(shown)) throw friendly({ message: `Expected the status "${status}", but the issue's page shows "${shown}".`, hint: 'The status is the Status field of the issue\'s page.' });
  const now = await h.issueNow(this);
  if (!h.exactly(status).test(String(now && now.status && now.status.name))) throw friendly({ message: `The page shows "${shown}", but the site has the status "${now && now.status && now.status.name}".`, hint: 'Reload the issue: the page may be older than the issue.' });
  if (resolution) {
    const r = await h.fieldOf(this, 'Resolution');
    if (!h.exactly(resolution).test(r)) throw friendly({ message: `Expected the resolution "${resolution}", but the issue's page shows "${r}".`, hint: 'A resolved or closed issue shows its resolution beside its status.' });
  }
});

/**
 * Assign the open issue to someone from its page's "Assign To:" (their username, as the list shows it, or "[Myself]").
 *
 * Example #1: When I assign the issue to "developer"
 * Example #2: When assign the issue to "manager"
 * Example #3: And I assign the issue to "developer"
 * Example #4: And assign the issue to "[Myself]"
 * Example #5: When we assign the issue to "developer"
 */
When(/^(I |we )*assign the issue to "([^"]*)"$/, async function (_who, who) {
  const page = this.page;
  await h.actOrExplain('assign the issue', `to "${who}"`, async () => {
    const select = page.locator('form[action="bug_update.php"] select[name="handler_id"]').first();
    const options = await select.locator('option').allInnerTexts();
    const label = options.find((o) => h.exactly(who).test(o));
    if (!label) throw new Error(`"${who}" is not one the issue may be given to (the list offers ${options.map((o) => o.trim()).filter(Boolean).join(', ')})`);
    await select.selectOption({ label });
    await page.locator('form[action="bug_update.php"] input[type="submit"]').first().click();
    await page.waitForURL(/view\.php\?id=\d+/, { timeout: h.budget(this) });
  }, 'The issue\'s page has "Assign To:" for an account that may give issues (a developer and above); it lists the accounts that may be given them.');
  await h.openIssue(this, { id: this.mantisbt.issue, summary: this.mantisbt.summary, project: { name: this.mantisbt.project } });
});

/**
 * The open issue is assigned to this person (their username, or their real name in the site's REST API).
 *
 * Example #1: Then the issue should be assigned to "developer"
 * Example #2: Then the issue should be assigned to "Developer Test"
 * Example #3: And the issue should be assigned to "manager"
 * Example #4: And the issue should be assigned to "Manager Test"
 * Example #5: Then the issue should be assigned to "developer"
 */
Then(/^the issue should be assigned to "([^"]*)"$/, async function (who) {
  const now = await h.issueNow(this);
  const handler = now && now.handler ? [String(now.handler.name || ''), String(now.handler.real_name || '')] : [];
  if (!handler.some((n) => h.exactly(who).test(n))) throw friendly({ message: `Expected the issue to be assigned to "${who}", but it is ${handler.length ? `assigned to ${handler.filter(Boolean).join(' / ')}` : 'assigned to nobody'}.`, hint: 'Assign To on the issue\'s page lists the usernames.' });
  const shown = await h.fieldOf(this, 'Assigned To');
  if (!handler.some((n) => n && shown.toLowerCase().includes(n.toLowerCase()))) throw friendly({ message: `The site has the assignee, but the page shows "${shown}".`, hint: 'Reload the issue: the page may be older than the issue.' });
});

/**
 * Attach a tag to the open issue from its page's Attach Tags.
 *
 * Example #1: When I attach the tag "login" to the issue
 * Example #2: When attach the tag "export" to the issue
 * Example #3: And I attach the tag "login" to the issue
 * Example #4: And attach the tag "webship-test" to the issue
 * Example #5: When we attach the tag "login" to the issue
 */
When(/^(I |we )*attach the tag "([^"]*)" to the issue$/, async function (_who, tag) {
  const page = this.page;
  await h.actOrExplain('attach the tag', tag, async () => {
    await page.locator('form[action="tag_attach.php"] input[name="tag_string"]').fill(tag);
    await page.locator('form[action="tag_attach.php"] input[type="submit"]').first().click();
    await page.waitForLoadState('domcontentloaded');
  }, 'The issue\'s page has Attach Tags for an account that may tag (a reporter and above).');
  await h.openIssue(this, { id: this.mantisbt.issue, summary: this.mantisbt.summary, project: { name: this.mantisbt.project } });
});

/**
 * The open issue has this tag.
 *
 * Example #1: Then the issue should have the tag "login"
 * Example #2: Then the issue should have the tag "export"
 * Example #3: And the issue should have the tag "login"
 * Example #4: And the issue should have the tag "webship-test"
 * Example #5: Then the issue should have the tag "login"
 */
Then(/^the issue should have the tag "([^"]*)"$/, async function (tag) {
  await h.assertPresence(this.page.locator('td.bug-tags a, .bug-tags a, a[href*="tag_view_page.php"]').filter({ hasText: h.exactly(tag) }), null, {
    label: `the tag "${tag}" on the issue`, hint: 'The issue\'s tags are its Tags field, each a link to the tag.', timeout: h.budget(this),
  });
});

/**
 * Attach a file to the open issue with a note (the page's Add Note takes files: its upload box, then Add Note), a file
 * of the project by its path from where the suite runs, or an absolute path.
 *
 * Example #1: When I attach the file "tests/fixtures/upload.txt" to the issue
 * Example #2: When attach the file "tests/fixtures/upload.txt" to the issue
 * Example #3: And I attach the file "tests/fixtures/upload.txt" to the issue
 * Example #4: And attach the file "tests/fixtures/upload.txt" to the issue
 * Example #5: When we attach the file "tests/fixtures/upload.txt" to the issue
 */
When(/^(I |we )*attach the file "([^"]*)" to the issue$/, async function (_who, file) {
  const full = path.isAbsolute(file) ? file : path.resolve(process.cwd(), file);
  if (!fs.existsSync(full)) throw friendly({ message: `No file ${file} to attach (${full}).`, hint: 'Name a file of the project, by its path from where the suite runs.' });
  const page = this.page;
  await h.actOrExplain('attach the file', path.basename(full), async () => {
    // The upload box's own input, which the page keeps outside the note's form.
    await page.locator('input.dz-hidden-input').first().setInputFiles(full);
    await page.locator('.dz-preview .dz-filename').filter({ hasText: path.basename(full) }).first().waitFor({ state: 'attached', timeout: h.budget(this) });
    // The box sends the note and its files in a request of its own, then the page loads again.
    const sent = page.waitForResponse((r) => /bugnote_add\.php/.test(r.url()) && r.request().method() === 'POST', { timeout: h.budget(this) });
    await page.locator('form#bugnoteadd input[type="submit"]').first().click();
    await sent;
    await page.waitForLoadState('load');
  }, 'The issue\'s Add Note takes files (its upload box) for an account that may attach them (a reporter and above), while the issue is not resolved or closed.');
  await h.openIssue(this, { id: this.mantisbt.issue, summary: this.mantisbt.summary, project: { name: this.mantisbt.project } });
});

/**
 * The open issue lists a file of this name, in the site's REST API too.
 *
 * Example #1: Then the issue should list the file "upload.txt"
 * Example #2: Then the issue should list the file "upload-error.txt"
 * Example #3: And the issue should list the file "upload.txt"
 * Example #4: And the issue should list the file "upload-error.txt"
 * Example #5: Then the issue should list the file "upload.txt"
 */
Then(/^the issue should list the file "([^"]*)"$/, async function (name) {
  const now = await h.issueNow(this);
  // The issue's own files, and those that came with its notes (each note's in the site's REST API).
  const notes = now && Array.isArray(now.notes) ? now.notes : [];
  const files = [...(now && Array.isArray(now.attachments) ? now.attachments : []), ...notes.flatMap((n) => (Array.isArray(n.attachments) ? n.attachments : []))]
    .map((f) => String(f.filename || ''));
  if (!files.some((f) => h.exactly(name).test(f))) throw friendly({ message: `Expected the issue to have the file "${name}", but it has ${files.length ? files.join(', ') : 'none'}.`, hint: 'Attach it first: When I attach the file "…" to the issue.' });
  try {
    await this.page.locator('a[href*="file_download.php"]').filter({ hasText: new RegExp(h.words(name)) }).first().waitFor({ state: 'attached', timeout: h.budget(this) });
  } catch {
    throw friendly({ message: `The site has the file "${name}", but the issue's page has no link to it.`, hint: 'The issue\'s files are listed with their download links (file_download.php).' });
  }
});

/**
 * Relate the open issue to another issue, by its summary or number, from its page's Relationships: "related to",
 * "duplicate of", "has duplicate", "parent of", "child of".
 *
 * Example #1: When I relate the issue to "Attachments larger than 2 MB fail" as "related to"
 * Example #2: When relate the issue to "#3" as "child of"
 * Example #3: And I relate the issue to "Webship test login" as "duplicate of"
 * Example #4: And relate the issue to "#1" as "related to"
 * Example #5: When we relate the issue to "Attachments larger than 2 MB fail" as "parent of"
 */
When(/^(I |we )*relate the issue to "([^"]*)" as "([^"]*)"$/, async function (_who, which, relationship) {
  const other = await h.issueNamed(this, which, this.mantisbt && this.mantisbt.project);
  const page = this.page;
  await h.actOrExplain('relate the issue', `to #${other.id} as "${relationship}"`, async () => {
    const select = page.locator('form[action="bug_relationship_add.php"] select[name="rel_type"]');
    const options = await select.locator('option').allInnerTexts();
    const label = options.find((o) => h.exactly(relationship).test(o));
    if (!label) throw new Error(`no relationship "${relationship}" (the page offers ${options.map((o) => o.trim()).join(', ')})`);
    await select.selectOption({ label });
    await page.locator('form[action="bug_relationship_add.php"] input[name="dest_bug_id"]').fill(String(other.id));
    await page.locator('form[action="bug_relationship_add.php"] input[type="submit"]').first().click();
    await page.waitForLoadState('domcontentloaded');
  }, 'The issue\'s page has Relationships for an account that may update the issue (an updater and above).');
  await h.openIssue(this, { id: this.mantisbt.issue, summary: this.mantisbt.summary, project: { name: this.mantisbt.project } });
});

/**
 * The open issue is related to another issue (by its summary or number), as this relationship when one is named.
 *
 * Example #1: Then the issue should be related to "Attachments larger than 2 MB fail"
 * Example #2: Then the issue should be related to "#3" as "child of"
 * Example #3: And the issue should be related to "Webship test login"
 * Example #4: And the issue should be related to "#1" as "related to"
 * Example #5: Then the issue should be related to "Attachments larger than 2 MB fail" as "related to"
 */
Then(/^the issue should be related to "([^"]*)"(?: as "([^"]*)")?$/, async function (which, relationship) {
  const other = await h.issueNamed(this, which, this.mantisbt && this.mantisbt.project);
  const now = await h.issueNow(this);
  const rels = (now && Array.isArray(now.relationships) ? now.relationships : []);
  const hit = rels.find((r) => Number(r.issue && r.issue.id) === Number(other.id));
  if (!hit) throw friendly({ message: `Expected the issue to be related to #${other.id} ("${other.summary}"), but it is related to ${rels.length ? rels.map((r) => `#${r.issue && r.issue.id}`).join(', ') : 'none'}.`, hint: 'Relate it first: When I relate the issue to "…" as "…".' });
  if (relationship) {
    const said = String(hit.type && (hit.type.label || hit.type.name) || '').replace(/-/g, ' ');
    if (!h.exactly(relationship).test(said)) throw friendly({ message: `Expected "${relationship}", but the issue is "${said}" #${other.id}.`, hint: 'The relationships: related to, duplicate of, has duplicate, parent of, child of.' });
  }
});

/**
 * Monitor the open issue from its page's Monitor: the account gets its mail.
 *
 * Example #1: When I monitor the issue
 * Example #2: When monitor the issue
 * Example #3: And I monitor the issue
 * Example #4: And monitor the issue
 * Example #5: When we monitor the issue
 */
When(/^(I |we )*monitor the issue$/, async function (_who) {
  const page = this.page;
  await h.actOrExplain('monitor the issue', `#${this.mantisbt.issue}`, async () => {
    await page.locator('form[action="bug_monitor_add.php"] input[type="submit"][value="Monitor"]').first().click();
    await page.waitForLoadState('domcontentloaded');
  }, 'The issue\'s page has Monitor for an account that may monitor it (a reporter and above).');
  await h.openIssue(this, { id: this.mantisbt.issue, summary: this.mantisbt.summary, project: { name: this.mantisbt.project } });
});

/**
 * The open issue is monitored by this person (their username or real name).
 *
 * Example #1: Then the issue should be monitored by "developer"
 * Example #2: Then the issue should be monitored by "Reporter Test"
 * Example #3: And the issue should be monitored by "developer"
 * Example #4: And the issue should be monitored by "Reporter Test"
 * Example #5: Then the issue should be monitored by "manager"
 */
Then(/^the issue should be monitored by "([^"]*)"$/, async function (who) {
  const now = await h.issueNow(this);
  const monitors = (now && Array.isArray(now.monitors) ? now.monitors : []);
  if (!monitors.some((m) => h.exactly(who).test(String(m.name || '')) || h.exactly(who).test(String(m.real_name || '')))) {
    throw friendly({ message: `Expected "${who}" to monitor the issue, but ${monitors.length ? monitors.map((m) => m.name).join(', ') : 'nobody'} does.`, hint: 'Monitor it first: When I monitor the issue.' });
  }
});

/**
 * The open issue was reported by this person (their username or real name).
 *
 * Example #1: Then the issue should be reported by "reporter"
 * Example #2: Then the issue should be reported by "Reporter Test"
 * Example #3: And the issue should be reported by "manager"
 * Example #4: And the issue should be reported by "Updater Test"
 * Example #5: Then the issue should be reported by "reporter"
 */
Then(/^the issue should be reported by "([^"]*)"$/, async function (who) {
  const now = await h.issueNow(this);
  const r = now && now.reporter ? [String(now.reporter.name || ''), String(now.reporter.real_name || '')] : [];
  if (!r.some((n) => h.exactly(who).test(n))) throw friendly({ message: `Expected the issue to be reported by "${who}", but it was reported by ${r.filter(Boolean).join(' / ') || 'nobody'}.`, hint: 'The reporter is the account that reported the issue.' });
});

/**
 * What the open issue does not let this account do: change its status (no "Change Status To:"), add a note (no
 * Add Note), or assign it (no "Assign To:").
 *
 * Example #1: Then I should not be able to change the status of the issue
 * Example #2: Then should not be able to add a note to the issue
 * Example #3: And I should not be able to assign the issue
 * Example #4: And should not be able to change the status of the issue
 * Example #5: Then we should not be able to add a note to the issue
 */
Then(/^(I |we )*should not be able to (change the status of the issue|add a note to the issue|assign the issue)$/, async function (_who, what) {
  const css = {
    'change the status of the issue': 'form[action="bug_change_status_page.php"] select[name="new_status"]',
    'add a note to the issue': 'form[action="bugnote_add.php"] textarea[name="bugnote_text"]',
    'assign the issue': 'form[action="bug_update.php"] select[name="handler_id"]',
  }[what];
  await this.page.locator('td.bug-summary').first().waitFor({ state: 'visible', timeout: h.budget(this) });
  if (await this.page.locator(css).count()) throw friendly({ message: `Expected not to be able to ${what}, but the issue's page offers it.`, hint: 'The issue\'s page offers only what the account\'s access level reaches.' });
});

/**
 * What the account may not do anywhere in the project: report an issue (its Report Issue page answers "Access
 * Denied", and the menu has no Report Issue).
 *
 * Example #1: Then I should not be able to report an issue
 * Example #2: Then should not be able to report an issue
 * Example #3: And I should not be able to report an issue
 * Example #4: And should not be able to report an issue
 * Example #5: Then we should not be able to report an issue
 */
Then(/^(I |we )*should not be able to report an issue$/, async function (_who) {
  const project = await h.findProject(this, this.mantisbt && this.mantisbt.project);
  await h.open(this, `/set_project.php?project_id=${project.id}&ref=bug_report_page.php`);
  await h.assertPresence(this.page.locator('.alert-danger, p.center').filter({ hasText: /Access Denied/i }), null, {
    label: 'the site\'s "Access Denied" for Report Issue', hint: 'A viewer may not report: the Report Issue page answers "Access Denied."', timeout: h.budget(this),
  });
});
