// Internal types for the M14 Setting module.
//
// `JiraConfig` is the decrypted credential bundle returned by
// `SettingService.getJiraConfig()` for use by `JiraService` (M17). It is
// never serialised to any HTTP response. Layering: the type lives here
// because `SettingService` produces it; `JiraService` imports it from this
// module (so the dependency direction is jira → setting, not the reverse).

export interface JiraConfig {
  apiUrl: string;
  email: string;
  apiToken: string; // plaintext, decrypted from settings.value
  projectKey: string;
}
