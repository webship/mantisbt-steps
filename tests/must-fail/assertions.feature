@must-fail
Feature: Assertions that must fail
  Each scenario asserts something that is not true on the test site: its last step must fail with the message its
  description announces, and a hint. The scenarios only read; tests/check-must-fail.js runs them.

  Scenario: A session that is not the account named
    Fails with: Expected to be logged in as "Manager Test", but the session is "Viewer Test" (viewer).
    Given I am a logged in user with the "viewer" user
    Then I should be logged in as "Manager Test"

  Scenario: A session that is there
    Fails with: Expected no session, but the site answers for "Viewer Test" (viewer).
    Given I am a logged in user with the "viewer" user
    Then I should not be logged in

  Scenario: A login that worked is not refused
    Fails with: Expected to see the login's message "incorrect", but it did not appear within
    Given I am not logged in
    When I log in with the "viewer" user
    Then the login should be refused with "incorrect"

  Scenario: A status the issue does not have
    Fails with: Expected the status "closed", but the issue's page shows "acknowledged".
    Given I am a logged in user with the "viewer" user
    When I open the issue "Exported reports have no date"
    Then the issue should have the status "closed"

  Scenario: A note the issue does not have
    Fails with: Expected to see the note "No such note was ever written", but it did not appear within
    Given I am a logged in user with the "viewer" user
    When I open the issue "Exported reports have no date"
    Then the issue should show the note "No such note was ever written"

  Scenario: A note by somebody else
    Fails with: Expected the note "Fixed with a larger upload limit." by "reporter", but it is by developer.
    Given I am a logged in user with the "viewer" user
    When I open the issue "Attachments larger than 2 MB fail"
    Then the issue should show the note "Fixed with a larger upload limit." by "reporter"

  Scenario: A tag the issue does not have
    Fails with: Expected to see the tag "login" on the issue, but it did not appear within
    Given I am a logged in user with the "viewer" user
    When I open the issue "Exported reports have no date"
    Then the issue should have the tag "login"

  Scenario: An assignee the issue does not have
    Fails with: Expected the issue to be assigned to "manager", but it is assigned to nobody.
    Given I am a logged in user with the "viewer" user
    When I open the issue "Exported reports have no date"
    Then the issue should be assigned to "manager"

  Scenario: A file the issue does not have
    Fails with: Expected the issue to have the file "upload.txt", but it has none.
    Given I am a logged in user with the "viewer" user
    When I open the issue "Exported reports have no date"
    Then the issue should list the file "upload.txt"

  Scenario: An issue the list does not show
    Fails with: Expected to see the issue "No such issue was ever reported" in the issue list, but it did not appear within
    Given I am a logged in user with the "viewer" user
    When I open the issue list of the project "Webship site"
    Then the issue list should show "No such issue was ever reported"

  Scenario: A summary that counts fewer
    Fails with: Expected at least 9 issue(s) "closed" in the summary, but it counts 1.
    Given I am a logged in user with the "manager" user
    When I open the project "Webship site"
    Then the summary should count at least 9 issues "closed"

  Scenario: Something the account may do
    Fails with: Expected not to be able to add a note to the issue, but the issue's page offers it.
    Given I am a logged in user with the "reporter" user
    When I open the issue "Exported reports have no date"
    Then I should not be able to add a note to the issue
