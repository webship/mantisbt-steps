#!/usr/bin/env bash
# Build the test site of this pack in a DDEV project: MantisBT from its release tarball on DDEV's php stack (Apache and
# PHP 8.3) and the project's own MariaDB, installed the way MantisBT's own CI installs it (a POST to admin/install.php),
# its core only, and its admin/ folder removed after. Then an administrator of this site in the place of the one
# MantisBT's installer starts with (its password made for this site, never printed), the accounts of the suite on
# their access levels in the project Webship site, and the sample content the features read (five issues at points of
# the workflow, with notes, a file, a relationship and tags, in two categories and two versions). It is what CI runs;
# on a machine with Docker, DDEV and 1 GB of free memory it makes the same site.
#
#   SITE_DIR=<folder>        where the project goes (default: ../mantisbt-site beside the pack)
#   RELEASE=<X.Y.Z>          the release of MantisBT (default: 2.29.0)
#   COUNTS_ONLY=1            build nothing: print what the site holds, one count a line (a run must leave them)
#   TIDY_ONLY=1              build nothing: remove what a stopped run left (its "Webship test …" issues, with their
#                            notes, files, relationships and history, and a tag a test made that no issue has)
#
# The tarball comes from MantisBT's downloads on SourceForge (mantis-stable/<release>/mantisbt-<release>.tar.gz), with
# retries, and its SHA-256 is checked before anything is unpacked: the default release's is in this file; another
# release's comes from the .digests file MantisBT publishes beside its tarball.
#
# The site answers at https://mantisbtsteps.ddev.site, the address cucumber.js opens by default. The site script
# (site/mantisbt-site.php) is the one of the Webship Workspace's MantisBT plugin: it runs in the web container, on
# MantisBT's own code, and what it reads (the accounts, their passwords) comes on its input.
set -euo pipefail

PACK="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-${PACK}/../mantisbt-site}"
NAME=mantisbtsteps
RELEASE="${RELEASE:-2.29.0}"
DEFAULT_RELEASE=2.29.0
DEFAULT_SHA256=bf878d36e241e46084e524a3364647471a8446780aff6d77447e4c5475ed2c9d
DOWNLOADS=https://sourceforge.net/projects/mantisbt/files/mantis-stable
PASSWORD='dD.123123ddd'

# The site script, in the web container, on MantisBT's own code; its input reaches it.
site() {
  docker exec -i "ddev-${NAME}-web" bash -c "cd /var/www/html/web && MANTISBT_ROOT=/var/www/html/web php /var/www/html/mantisbt/mantisbt-site.php $*"
}

if [ "${COUNTS_ONLY:-}" = 1 ] ; then
  counts="$(site counts < /dev/null)"
  printf '%s\n' "${counts}" | tail -n 1 | python3 -c 'import json, sys; [print(f"{k}: {v}") for k, v in json.loads(sys.stdin.read()).items()]'
  exit 0
fi
if [ "${TIDY_ONLY:-}" = 1 ] ; then
  site tidy < /dev/null
  exit 0
fi

secret() { head -c 200 /dev/urandom | base64 -w0 | tr -dc 'A-Za-z0-9' | head -c "$1" ; }

[[ "${RELEASE}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "RELEASE takes a release of MantisBT (2.29.0), not ${RELEASE}." ; exit 1 ; }
mkdir -p "${SITE_DIR}/mantisbt" "${SITE_DIR}/web"
SITE_DIR="$(cd "${SITE_DIR}" && pwd)"
cd "${SITE_DIR}"

# The release tarball, with retries, and its SHA-256 checked before anything is unpacked.
tarball="mantisbt-${RELEASE}.tar.gz"
if [ "${RELEASE}" = "${DEFAULT_RELEASE}" ] ; then
  sha="${DEFAULT_SHA256}"
else
  digests="$(curl -sSL --retry 5 --retry-all-errors --connect-timeout 20 "${DOWNLOADS}/${RELEASE}/${tarball}.digests/download" || true)"
  sha="$(printf '%s\n' "${digests}" | sed -n "s/^\([0-9a-f]\{64\}\) [ *]${tarball}\$/\1/p" | head -n 1)"
  [ -n "${sha}" ] || { echo "MantisBT ${RELEASE} has no SHA-256 beside its tarball at ${DOWNLOADS}/${RELEASE}/." ; exit 1 ; }
fi
echo "Downloading MantisBT ${RELEASE} (${DOWNLOADS}/${RELEASE}/${tarball})."
curl -sSL --retry 5 --retry-all-errors --connect-timeout 20 -o "mantisbt/${tarball}" "${DOWNLOADS}/${RELEASE}/${tarball}/download"
( cd mantisbt && printf '%s  %s\n' "${sha}" "${tarball}" | sha256sum -c --quiet - ) || { echo "The tarball is not the one its SHA-256 says: nothing was unpacked." ; exit 1 ; }
tar -xzf "mantisbt/${tarball}" -C web --strip-components=1
rm -f "mantisbt/${tarball}"
cp "${PACK}/site/mantisbt-site.php" mantisbt/

# DDEV's php stack: Apache and PHP 8.3 (MantisBT 2.29 asks for PHP 8.1 or later), and MariaDB 11.4, as the Webship
# Workspace builds MantisBT.
ddev config --project-type=php --docroot=web --php-version=8.3 --webserver-type=apache-fpm --project-name="${NAME}" \
  --database=mariadb:11.4 < /dev/null
echo "Starting MantisBT ${RELEASE}."
ddev start -y < /dev/null

# MantisBT's own installer: the schema in the project's database, then config/config_inc.php with its values.
query='install=2&db_type=mysqli&hostname=db&database_name=db&db_username=db&db_password=db&admin_username=db&admin_password=db&timezone=UTC&path='
installed="$(ddev exec "curl -s -m 300 --data '${query}' http://127.0.0.1/admin/install.php" < /dev/null 2>&1 || true)"
if ! grep -q 'Installation Complete' <<< "${installed}" ; then
  echo "MantisBT's installer did not complete; the end of what it said:"
  printf '%s\n' "${installed}" | sed 's/<[^>]*>//g' | grep -v '^\s*$' | tail -n 20
  exit 1
fi
[ -f web/config/config_inc.php ] || { echo "MantisBT's installer wrote no config/config_inc.php." ; exit 1 ; }
cat >> web/config/config_inc.php <<PHPEOF

# The test site's address (MantisBT builds its links from it), no sign-up (the suite's accounts are made for it), and
# example addresses for its mail, which DDEV's mail catcher takes.
\$g_path = 'https://${NAME}.ddev.site/';
\$g_allow_signup = OFF;
\$g_webmaster_email = 'webmaster@example.com';
\$g_from_email = 'mantisbt@example.com';
\$g_return_path_email = 'mantisbt@example.com';
PHPEOF
# An installed site needs admin/ no more, and MantisBT warns while it is there.
rm -rf web/admin
[ ! -e web/admin ] || { echo "MantisBT's admin/ folder could not be removed." ; exit 1 ; }

code=''
for attempt in $(seq 1 100) ; do
  code="$(ddev exec "curl -s -o /dev/null -m 15 -w '%{http_code}' http://127.0.0.1/login_page.php" < /dev/null 2>/dev/null | tr -d '\r' | tail -n 1 || true)"
  [ "${code}" = 200 ] && break
  [ "${attempt}" = 100 ] && { echo "MantisBT did not answer (${code:-none})." ; ddev logs --tail 80 < /dev/null || true ; exit 1 ; }
  sleep 3
done

# An administrator of this site in the place of MantisBT's own (administrator, password root): its password made for
# this site, never printed. Then the project Webship site with its categories and versions, the accounts of the suite
# on their access levels in it, and the sample content.
ADMIN_PASSWORD="Aa1.$(secret 20)" python3 -c 'import json, os; print(json.dumps({"name": "webmaster", "password": os.environ["ADMIN_PASSWORD"], "email": "webmaster@example.org", "realname": "Webmaster"}))' | site admin
python3 - <<'PYEOF' | site project
import json
print(json.dumps({"name": "Webship site", "description": "The project the scenarios report and work on.",
      "categories": ["Interface", "Back end"],
      "versions": [{"name": "1.0", "released": True, "description": "The first release."},
                   {"name": "1.1", "released": False, "description": "The next release."}]}))
PYEOF
python3 - "${PASSWORD}" <<'PYEOF' | site accounts
import json, sys
password = sys.argv[1]
accounts = [{"name": name, "email": name + "@example.org", "password": password, "realname": name.capitalize() + " Test", "access": name}
            for name in ["manager", "developer", "updater", "reporter", "viewer"]]
print(json.dumps({"project": "Webship site", "accounts": accounts}))
PYEOF
python3 - <<'PYEOF' | site sample
import json
issues = [
    {"summary": "The login page does not keep the username", "description": "After a wrong password the username field is empty again.",
     "reporter": "reporter", "category": "Interface", "severity": "minor", "priority": "normal", "tags": ["login"],
     "notes": [{"author": "developer", "text": "Reproduced: the redirect clears the field."}],
     "handler": "developer", "status": "assigned", "target_version": "1.1"},
    {"summary": "Exported reports have no date", "description": "The CSV export of the issue list has no column for the date submitted.",
     "reporter": "updater", "category": "Back end", "severity": "feature", "priority": "low", "tags": ["export"],
     "status": "acknowledged"},
    {"summary": "Attachments larger than 2 MB fail", "description": "An upload of a 3 MB file ends with an error page.",
     "reporter": "reporter", "category": "Back end", "severity": "major", "priority": "high",
     "file": {"name": "upload-error.txt", "content": "The upload stopped at 2 MB.\n"},
     "notes": [{"author": "developer", "text": "Fixed with a larger upload limit."}, {"author": "reporter", "text": "Confirmed: a 3 MB file goes through now."}],
     "handler": "developer", "status": "resolved", "resolution": "fixed", "fixed_in_version": "1.0", "target_version": "1.0"},
    {"summary": "The upload error page has no way back", "description": "The error page after a failed upload has no link back to the issue.",
     "reporter": "manager", "category": "Interface", "severity": "minor", "priority": "normal", "related_to": 2,
     "handler": "developer", "status": "closed", "resolution": "fixed", "fixed_in_version": "1.0", "target_version": "1.0"},
    {"summary": "A typo in the welcome mail", "description": "The welcome mail says \"Welcom\".",
     "reporter": "reporter", "category": "General", "severity": "text", "priority": "low"},
]
print(json.dumps({"project": "Webship site", "issues": issues}))
PYEOF
site list < /dev/null

version="$(sed -n "s/^define( 'MANTIS_VERSION', '\([^']*\)' );.*/\1/p" web/core/constant_inc.php | head -n 1)"
echo "The site: https://${NAME}.ddev.site (MantisBT ${version})"
[ -n "${GITHUB_ENV:-}" ] && echo "LAUNCH_URL=https://${NAME}.ddev.site" >> "${GITHUB_ENV}"
exit 0
