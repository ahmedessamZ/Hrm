// M17 — Jira Integration shared types
//
// Response shapes for the Jira-backed endpoints. All values are computed
// live from the Jira REST API on every request — none of these are
// persisted in the database.

export type JiraStatusCategory = 'to_do' | 'in_progress' | 'done';

export interface JiraStatus {
  name: string;
  category: JiraStatusCategory;
}

export interface JiraPriority {
  name: string;
  icon_url: string | null;
}

export interface JiraIssueType {
  name: string;
  icon_url: string | null;
}

export interface JiraUser {
  display_name: string;
  email: string | null;
}

export interface JiraTransition {
  id: string;
  name: string;
}

export interface JiraTaskListItem {
  issue_key: string;
  summary: string;
  status: JiraStatus;
  priority: JiraPriority | null;
  type: JiraIssueType;
  assignee: JiraUser | null;
  due_date: string | null;
  updated_at: string;
}

// Raw ADF node — we don't model the inner structure tightly because
// Atlassian extends ADF over time. Consumers either render it via
// the official Atlassian library or display the flattened plain text.
export type JiraAdfDocument = {
  type: 'doc';
  version: number;
  content?: unknown[];
};

export interface JiraTaskDetail extends JiraTaskListItem {
  description: string | null;
  description_adf: JiraAdfDocument | null;
  reporter: JiraUser | null;
  labels: string[];
  available_transitions: JiraTransition[];
  created_at: string;
}

export interface JiraConnectionTestResult {
  project_name: string;
  project_key: string;
  server_info: string;
}

// Pagination meta returned alongside a JiraTaskListItem[] data array.
export interface JiraTaskListMeta {
  limit: number;
  next_page_token: string | null;
}
