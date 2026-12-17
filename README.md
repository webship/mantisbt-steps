<p align="center"><img src="https://raw.githubusercontent.com/webship/mantisbt-steps/2.0.x/assets/logo.png" alt="MantisBT logo" width="232"></p>

# mantisbt-steps

[![Test](https://github.com/webship/mantisbt-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/mantisbt-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/mantisbt-steps) · [GitHub](https://github.com/webship/mantisbt-steps) · [Issues](https://github.com/webship/mantisbt-steps/issues) · [Releases](https://github.com/webship/mantisbt-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/mantisbt-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing MantisBT, the open-source issue tracker, with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. The pack covers what an issue goes through:

- **logging in and out**: an account of the users registry by its handle, the site's two login forms (the username,
  then the password), a refused login, who the session is, logging out;
- **a project**: made the current one by its name, and a page above an account's access level answered with
  "Access Denied";
- **a new issue** reported in a category through Report Issue;
- **one issue** on its own page: a note, a tag, an assignee, its status from new through confirmed and resolved to
  closed, and reopened, a file sent with a note, a relationship to another issue, a monitor, and who reported it, each
  through its own control;
- **the views**: View Issues and its search, My View's boxes, the change log and the roadmap of the versions, and the
  summary by status;
- **what an access level may not do**: a viewer neither reports, nor adds a note, nor changes a status; a reporter does
  not assign.

The steps make and remove their test content through the site's own REST API, as a managing account (the project's
manager) logged in with its username and password, apart from the browser: an issue a scenario makes goes after it, so
a run leaves the site as it found it.

No step phrase names the platform: a scenario reads `When I resolve the issue as "fixed"` and
`Then the issue should have the status "resolved"`.

CI builds a real MantisBT site with [DDEV](https://ddev.com) on the runner (MantisBT's release tarball, its SHA-256
checked, on DDEV's php stack and the project's own MariaDB, installed by MantisBT's own installer, its core only, the
accounts of the suite on their access levels in the sample project, the sample content), runs the whole suite against
it twice on every push and pull request, checks after each run that the site holds what it held before, then runs the
assertions that must fail; see [The test site](#the-test-site) and
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Every feature starts by logging in: an account of the users registry, by its handle.

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "developer" user` | Logs in as an account of the users registry, by its handle. The first time in a run through the login forms, then its session is put back |
| `When I log in with the "developer" user` | Fills and submits the two login forms (the username, then the password, "Keep me logged in" left off) and waits until the session is the account's |
| `When I log in as "developer" with the password "wrong"` | Fills and submits the forms with a username and a password as typed, and asserts nothing: for scenarios about the login itself |
| `Given I am not logged in` | The browser forgets its session |
| `When I log out` | Logs out from the user menu (the account's name, top right), Logout, and waits until the session is gone |
| `Then I should be logged in as "Developer Test"` | The session is the account's: its real name or its username |
| `Then I should not be logged in` | The site answers no account for the browser's cookies |
| `Then the login should be refused with "the username/password you entered is incorrect"` | The login page came back with the site's alert, and no session |

```gherkin
Scenario: A developer logs in through the forms and out again
  Given I am not logged in
  When I log in with the "developer" user
  Then I should be logged in as "Developer Test"
  When I log out
  Then I should not be logged in
```

The site keeps a session in its cookies: the steps ask the site's REST API (`users/me`) who the session is, with the
browser's own cookies, and put an account's session back (its cookies) after its first login.

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, curl, python3, Node.js 24 or later with npm, and about
1 GB of free memory for Apache, PHP and MariaDB. MantisBT runs in DDEV's containers.

**1. The site.** The pack's own build script (the one CI runs) makes the site in a DDEV project: MantisBT 2.29.0
(`RELEASE` for another release) from its release tarball, on DDEV's php stack (Apache and PHP 8.3) and MariaDB 11.4,
an administrator of this site in the place of the one MantisBT's installer starts with, the five accounts of
[Test users](#test-users), and the sample content (see [The test site](#the-test-site)). It takes a minute or two (the
tarball is a download of about 30 MB). MantisBT speaks MySQL, MariaDB and PostgreSQL; the test site runs MariaDB, as the
Webship Workspace builds MantisBT.

```bash
git clone https://github.com/webship/mantisbt-steps.git
SITE_DIR="$PWD/mantisbt-site" mantisbt-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://mantisbtsteps.ddev.site`. In the [Webship Workspace](https://github.com/webship/workspace),
its MantisBT plugin builds the same site in a sites folder, on DDEV, Docker Compose, Podman or Kubernetes, and wires
this pack into the testing setup of the site:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-mantisbt
bash core/scripts/plugins.sh --activate mantisbt --with-needs
bash core/scripts/plugins.sh --install mantisbt --with-needs
bash dev/cmd-mantisbt-project.sh mbsite --install --add-users --sample-content
bash dev/cmd-tools-testing.sh mbsite --run
```

**2. A test project.**

```bash
mkdir mantisbt-tests && cd mantisbt-tests
npm init -y
npm install --save-dev webship-js @webship-js/mantisbt-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/mantisbt-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
worldParameters: {
  launchUrl: process.env.LAUNCH_URL || 'https://mantisbtsteps.ddev.site',
  // The account that makes and removes test content through the site's REST API: the manager of the projects used.
  manager: process.env.MANAGER || 'manager',
  // The project a step works in when it names none (its name).
  project: process.env.PROJECT || 'Webship site',
  // The site logs in with the username, and the name is the account's real name.
  users: {
    manager: { username: process.env.MANTISBT_MANAGER_USER || 'manager', password: process.env.MANTISBT_MANAGER_PASSWORD, name: 'Manager Test' },
    developer: { username: process.env.MANTISBT_DEVELOPER_USER || 'developer', password: process.env.MANTISBT_DEVELOPER_PASSWORD, name: 'Developer Test' },
    updater: { username: process.env.MANTISBT_UPDATER_USER || 'updater', password: process.env.MANTISBT_UPDATER_PASSWORD, name: 'Updater Test' },
    reporter: { username: process.env.MANTISBT_REPORTER_USER || 'reporter', password: process.env.MANTISBT_REPORTER_PASSWORD, name: 'Reporter Test' },
    viewer: { username: process.env.MANTISBT_VIEWER_USER || 'viewer', password: process.env.MANTISBT_VIEWER_PASSWORD, name: 'Viewer Test' },
  },
  // … webship-js's own parameters (minWaitTime, screenshot, javascript …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. Run.**

```bash
npx cucumber-js                                   # every feature
npx cucumber-js tests/features/issues.feature     # one feature
CUCUMBER_TAGS=@views npx cucumber-js              # one tag
```

## Install

```bash
npm install --save-dev webship-js @webship-js/mantisbt-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-mantisbt`](https://webship.co/docs/webship-workspace/1.0.x/plugins/mantisbt) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-mantisbt#install).

## Steps

### Projects

| Step | What it does |
| --- | --- |
| `When I open the project "Webship site"` | Makes it the current project, by its name, as the project menu does, and waits until the site holds it (with one project the site shows no project menu) |
| `Then I should be refused the page "/manage_user_page.php"` | The site answers the page with its "Access Denied." (`@js-off`) |

### Test content

| Step | What it does |
| --- | --- |
| `Given there is an issue "Webship test …" in the project "Webship site"` | Makes it through the site's REST API as the managing account, in the category General, when there is none. It goes after the scenario |
| `Given there is no issue "Webship test …" in the project "Webship site"` | Removes any of the summary, for good |
| `When I report the issue "Webship test …" in the category "Interface"` | Through Report Issue: the category (General when none is named), the summary and a description, then Submit Issue. Its page opens, and it goes after the scenario |

### One issue

An issue opens on its own page (`view.php?id=<number>`); its controls are on that page. The steps read what they
changed back from the site's REST API.

| Step | What it does |
| --- | --- |
| `When I open the issue "…"` | Opens it by its summary, or by its number ("#1"), in the scenario's project |
| `When I add the note "…" to the issue` | Through Add Note: the text, then Add Note |
| `Then the issue should show the note "…"` (`… by "developer"`) | Its page shows the note, written by that account when one is named (its username or real name) |
| `When I attach the tag "login" to the issue` | Through Attach Tags: one of the site's tags or a new one |
| `Then the issue should have the tag "login"` | Its page shows the tag |
| `When I assign the issue to "developer"` | Through "Assign To:": a username, as the list shows it, or "[Myself]" |
| `Then the issue should be assigned to "developer"` | Its handler, by username or real name |
| `When I change the status of the issue to "confirmed"` | Through "Change Status To:", then the status page's button |
| `When I resolve the issue as "fixed"` | To resolved, with the resolution ("fixed", "unable to reproduce", "not fixable", "duplicate", "no change required", "suspended", "won't fix") |
| `When I close the issue` / `When I reopen the issue` | Through "Change Status To:" closed, or the Close button of a resolved issue / its Reopen (to feedback) |
| `Then the issue should have the status "resolved"` (`… and the resolution "fixed"`) | On its page and in the site's REST API |
| `When I attach the file "tests/fixtures/upload.txt" to the issue` | Sends the file with a note: Add Note's upload box, then Add Note. A path from where the suite runs, or an absolute one |
| `Then the issue should list the file "upload.txt"` | Its page links the file, and the site has it (with the issue, or with one of its notes) |
| `When I relate the issue to "…" as "related to"` | Through Relationships: another issue by its summary or number, as "related to", "duplicate of", "has duplicate", "parent of" or "child of" |
| `Then the issue should be related to "…"` (`… as "related to"`) | The relationship, as the site has it |
| `When I monitor the issue` | Through Monitor: the account gets the issue's mail |
| `Then the issue should be monitored by "updater"` | Its monitors, by username or real name |
| `Then the issue should be reported by "reporter"` | Its reporter, by username or real name |

### The views

| Step | What it does |
| --- | --- |
| `When I open the issue list of the project "Webship site"` | View Issues of the project, from its default filter (the site keeps each account's filter: the step resets it) |
| `When I search the issue list for "export"` | Its search box, then Enter |
| `Then the issue list should show "…"` / `should not show "…"` | An issue of the summary is (not) in the list; the default filter leaves out the closed ones |
| `Then My View should list "…" in "Assigned to Me"` / `should not list` | A box of My View: Assigned to Me, Unassigned, Reported by Me, Resolved, Recently Modified, Monitored by Me |
| `Then the change log of the version "1.0" should list "…"` / `should not list` | The issues fixed in a released version |
| `Then the roadmap of the version "1.1" should list "…"` / `should not list` | The issues that target a version |
| `Then the summary should count at least 1 issue "resolved"` | The column "total" of the status's row in the summary's table "By Status" (a manager and above) |

### What an access level may not do

| Step | What it does |
| --- | --- |
| `Then I should not be able to report an issue` | Report Issue answers "Access Denied", and the menu has no Report Issue (a viewer's) |
| `Then I should not be able to add a note to the issue` | The issue's page has no Add Note (a viewer's) |
| `Then I should not be able to change the status of the issue` | The issue's page has no "Change Status To:" (below a developer) |
| `Then I should not be able to assign the issue` | The issue's page has no "Assign To:" (below a developer) |

Every step carries five example phrasings in its JSDoc, and `npm run test:examples` checks that each one matches its
own step only.

## Rules of a suite

- Log in by a handle of the users registry; never write a password into a feature.
- Never create or delete an account in a suite: accounts are configuration, made by the build of the site.
- Change only what the scenario made: a note, a tag, an assignee, a status, a file, a relationship and a monitor go on
  an issue of `Given there is an issue "…"` or `When I report the issue "…"`, which goes after the scenario.
- Name test content "Webship test …", and tag with a tag the site has: a tag a test makes outlives the issue. A run
  that was stopped half way leaves its issues; the Workspace's `cmd-tools-mantisbt-cli.sh <site> --tidy` deletes them
  for good with MantisBT's own code (their notes, files, relationships and history go with them), and the tags a test
  made that no issue has; or delete them as the managing account.
- A page an account may not open makes the browser log the refused page: give those scenarios `@js-off`.
- MantisBT locks an account after 5 failed logins in a row (`max_failed_login_count`), until an administrator unlocks
  it (Manage Users, Reset Password) or the Workspace's `cmd-tools-add-users.sh <site> mantisbt` gives the accounts
  back their values. A suite tries a wrong password once.

## Users and roles

The accounts this suite signs in as, each with a real role of MantisBT (the build makes them with its own tools).

| User | Role in MantisBT | What they can do |
| --- | --- | --- |
| `manager` | manager | Project management, summary |
| `developer` | developer | Assigns and resolves |
| `updater` | updater | Updates issues |
| `reporter` | reporter | Reports issues |
| `viewer` | viewer | Reads only |

Roles as MantisBT documents them: https://mantisbt.org/docs/master/en-US/Admin_Guide/html-desktop/#admin.user.access

## Test users

The accounts the features log in as, each with the password `dD.123123ddd`, each named after its access level, the one
it has on the site and in the project Webship site:

| Handle | Username | Real name | Its access level |
| --- | --- | --- | --- |
| `manager` | `manager` | Manager Test | Manager: the managing account, and the summary |
| `developer` | `developer` | Developer Test | Developer: assigns, changes the status, resolves and closes |
| `updater` | `updater` | Updater Test | Updater: edits an issue and relates it |
| `reporter` | `reporter` | Reporter Test | Reporter: reports, adds notes, tags, files and monitors |
| `viewer` | `viewer` | Viewer Test | Viewer: reads, and changes nothing |

Their addresses are `@example.org`: MantisBT refuses an account an address of its list of disposable domains, which
has example.com. The build makes them with MantisBT's own code, in the web container: the passwords come on the
script's input, never on a command line, and MantisBT hashes them as its own forms do.

## The test site

`.github/scripts/build-ddev-site.sh` builds it, and `COUNTS_ONLY=1` makes it print what the site holds (issues, notes,
files, relationships, tags, the issues' tags, accounts, projects): CI compares them before and after each run, and
`TIDY_ONLY=1` must find nothing a run left. The tarball comes from MantisBT's downloads on SourceForge
(`mantis-stable/<release>/mantisbt-<release>.tar.gz`), with retries, and its SHA-256 is checked before anything is
unpacked: the default release's is in the script, another release's comes from the `.digests` file MantisBT publishes
beside its tarball. MantisBT's own installer (`admin/install.php`) makes the schema; its `admin/` folder is removed
after, and CI checks that it is gone. MantisBT keeps the files of issues in its database (its default), so the
database holds the whole site.

The sample content, in the project Webship site, with the categories Interface and Back end (and MantisBT's General),
the version 1.0 (released) and 1.1:

- "The login page does not keep the username" (#1): by the reporter, in Interface, tagged login, assigned to the
  developer, with the developer's note, targeting 1.1;
- "Exported reports have no date" (#2): by the updater, in Back end, tagged export, acknowledged, nobody's;
- "Attachments larger than 2 MB fail" (#3): by the reporter, in Back end, with the file upload-error.txt and notes of
  the developer and the reporter, resolved as fixed in 1.0;
- "The upload error page has no way back" (#4): by the manager, in Interface, related to #3, closed as fixed in 1.0
  (the issue list leaves it out);
- "A typo in the welcome mail" (#5): by the reporter, in General, new.

The features read the sample content and never change it. The site script (`site/mantisbt-site.php`) is the one of the
Webship Workspace's MantisBT plugin: it runs in the web container, on MantisBT's own code (its commands and APIs).

The site runs MantisBT's core only: the pack has no step for a plugin of MantisBT's own.

## The assertions that must fail

`tests/must-fail/` holds scenarios that assert something that is not true on the test site; `npm run test:must-fail`
runs them and checks that each fails at its last step with the message its description announces, and a hint. A step
that cannot fail proves nothing.

## Logo

The logo is MantisBT's own, `images/mantis_logo.png` of the MantisBT 2.29.0 release, unmodified. The name and the mark
are MantisBT's. It names the platform the pack tests.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT (see `LICENSE`). MantisBT itself is GPL-2.0: the pack drives a running site and carries none of its code. Its
repository's tests were read for their flows only.
