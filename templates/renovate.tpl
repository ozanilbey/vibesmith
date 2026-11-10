{
  "$schema": "https://docs.renovatebot.com/renovate-schema.json",
  "description": "Created by create-claude-app for decision do.dependencies=renovate. Weekly grouped updates; security fixes immediately. See DECISIONS.md.",
  "extends": ["config:recommended", ":semanticCommitsDisabled"],
  "schedule": ["before 6am on monday"],
  "timezone": "Etc/UTC",
  "prConcurrentLimit": 3,
  "rangeStrategy": "bump",
  "lockFileMaintenance": { "enabled": true, "schedule": ["before 6am on monday"] },
  "packageRules": [
    {
      "description": "One PR per week for everything that is not a security fix",
      "matchManagers": ["npm", "github-actions"],
      "groupName": "weekly dependencies"
    },
    {
      "description": "Major versions get their own PR so breaking changes are reviewed alone",
      "matchUpdateTypes": ["major"],
      "groupName": null
    }
  ],
  "vulnerabilityAlerts": {
    "enabled": true,
    "schedule": ["at any time"],
    "labels": ["security"],
    "groupName": null
  },
  "osvVulnerabilityAlerts": true
}
