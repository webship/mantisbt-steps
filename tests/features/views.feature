@views
Feature: The views of a project's issues
  View Issues lists the open issues of the current project and searches them; My View has a box for each kind of
  issue of the account; the change log and the roadmap list the issues of each version; the summary counts them by
  status, for a manager.

  Scenario: The issue list and its search
    Given I am a logged in user with the "developer" user
    When I open the issue list of the project "Webship site"
    Then the issue list should show "The login page does not keep the username"
    And the issue list should not show "The upload error page has no way back"
    When I search the issue list for "export"
    Then the issue list should show "Exported reports have no date"
    And the issue list should not show "The login page does not keep the username"

  Scenario: My View of a developer
    Given I am a logged in user with the "developer" user
    When I open the project "Webship site"
    Then My View should list "The login page does not keep the username" in "Assigned to Me"
    And My View should not list "Exported reports have no date" in "Assigned to Me"

  Scenario: The summary of a manager
    Given I am a logged in user with the "manager" user
    When I open the project "Webship site"
    Then the summary should count at least 1 issue "resolved"
    And the summary should count at least 1 issue "closed"

  Scenario: The change log and the roadmap of the versions
    Given I am a logged in user with the "reporter" user
    When I open the project "Webship site"
    Then the change log of the version "1.0" should list "Attachments larger than 2 MB fail"
    And the change log of the version "1.0" should not list "Exported reports have no date"
    And the roadmap of the version "1.1" should list "The login page does not keep the username"
