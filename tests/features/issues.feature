@issues
Feature: One issue, from its report to its close
  A reporter reports an issue, a developer works it on its page: a note, a tag, an assignee, its status up to resolved
  and closed. Everything a scenario makes is named "Webship test …" and goes after it; a tag is one the site has, so
  none is left behind.

  Scenario: A reporter reports an issue in a category
    Given there is no issue "Webship test report"
    And I am a logged in user with the "reporter" user
    When I report the issue "Webship test report" in the category "Interface"
    Then the issue should have the status "new"
    And the issue should be reported by "reporter"

  Scenario: A developer works an issue: a note, a tag, an assignee and a status
    Given there is an issue "Webship test work" in the project "Webship site"
    And I am a logged in user with the "developer" user
    When I open the issue "Webship test work"
    And I add the note "Checked on the test site" to the issue
    And I attach the tag "login" to the issue
    And I assign the issue to "developer"
    And I change the status of the issue to "confirmed"
    Then the issue should show the note "Checked on the test site" by "developer"
    And the issue should have the tag "login"
    And the issue should be assigned to "developer"
    And the issue should have the status "confirmed"

  Scenario: A developer resolves an issue and closes it, and reopens it
    Given there is an issue "Webship test resolve"
    And I am a logged in user with the "developer" user
    When I open the issue "Webship test resolve"
    And I resolve the issue as "fixed"
    Then the issue should have the status "resolved" and the resolution "fixed"
    When I close the issue
    Then the issue should have the status "closed"
    When I reopen the issue
    Then the issue should have the status "feedback"

  Scenario: A file, a relationship and a monitor
    Given there is an issue "Webship test file"
    And I am a logged in user with the "updater" user
    When I open the issue "Webship test file"
    And I attach the file "tests/fixtures/upload.txt" to the issue
    And I relate the issue to "Attachments larger than 2 MB fail" as "related to"
    And I monitor the issue
    Then the issue should list the file "upload.txt"
    And the issue should be related to "Attachments larger than 2 MB fail" as "related to"
    And the issue should be monitored by "updater"

  Scenario: The sample issue that was fixed shows its notes and its file
    Given I am a logged in user with the "viewer" user
    When I open the issue "Attachments larger than 2 MB fail"
    Then the issue should have the status "resolved" and the resolution "fixed"
    And the issue should show the note "Fixed with a larger upload limit." by "developer"
    And the issue should list the file "upload-error.txt"
