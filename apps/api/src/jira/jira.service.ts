import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  JiraConnectionTestResult,
  JiraTaskListItem,
  JiraTaskDetail,
  JiraTransition,
  JiraAdfDocument,
  JiraStatusCategory,
} from '@hrm/types';
import type { QueryJiraTasksDto, TestJiraConnectionDto } from '@hrm/dto';
import { PrismaService } from '../prisma/prisma.service';
import { SettingService } from '../setting/setting.service';
import type { JiraConfig } from '../setting/setting.types';
import { JiraHttpClient } from './jira-http.client';
import { adfToText } from './utils/adf-to-text.util';

interface JiraProjectResponse {
  name: string;
  key: string;
}

interface JiraUserSearchEntry {
  accountId: string;
  emailAddress?: string | null;
  displayName?: string;
  active?: boolean;
}

interface JiraIssueFields {
  summary?: string;
  status?: { name?: string; statusCategory?: { key?: string } };
  priority?: { name?: string; iconUrl?: string };
  issuetype?: { name?: string; iconUrl?: string };
  assignee?: { displayName?: string; emailAddress?: string | null } | null;
  reporter?: { displayName?: string; emailAddress?: string | null } | null;
  description?: unknown; // ADF JSON tree, or null
  labels?: string[];
  duedate?: string | null;
  updated?: string;
  created?: string;
}

interface JiraTransitionsResponse {
  transitions?: { id: string; name: string }[];
}

interface JiraIssue {
  key: string;
  fields: JiraIssueFields;
}

interface JiraSearchJqlResponse {
  issues?: JiraIssue[];
  nextPageToken?: string;
}

const STATUS_CATEGORY_MAP: Record<string, JiraStatusCategory> = {
  new: 'to_do',
  indeterminate: 'in_progress',
  done: 'done',
};

const SORT_FIELD_MAP: Record<NonNullable<QueryJiraTasksDto['sort_by']>, string> = {
  updated: 'updated',
  created: 'created',
  priority: 'priority',
};

const STATUS_FILTER_TO_CATEGORY: Record<string, string> = {
  to_do: '"To Do"',
  in_progress: '"In Progress"',
  done: '"Done"',
};

const SEARCH_FIELDS = [
  'summary',
  'status',
  'priority',
  'issuetype',
  'assignee',
  'duedate',
  'updated',
  'created',
];

/**
 * M17 — Orchestrates all Jira REST API calls. Public methods are added per
 * user story (US1: testConnection; US2: resolveAccountId, searchTasks;
 * US3: getTaskDetail; US4: executeTransition).
 */
@Injectable()
export class JiraService {
  private readonly logger = new Logger(JiraService.name);

  constructor(
    private readonly http: JiraHttpClient,
    private readonly settings: SettingService,
    private readonly prisma: PrismaService,
  ) {}

  // ── Helpers ────────────────────────────────────────────────────────────

  /**
   * Looks up the authenticated employee's email by their auth-user id.
   * Returns null if the employee row was deleted (very unusual since the
   * EmployeeGuard already verified type === 'employee', but defensive).
   */
  async getEmployeeEmail(employeeId: string): Promise<string | null> {
    const row = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { email: true },
    });
    return row?.email ?? null;
  }

  private mapStatusCategory(jiraCategoryKey: string | undefined): JiraStatusCategory {
    if (!jiraCategoryKey) return 'to_do';
    return STATUS_CATEGORY_MAP[jiraCategoryKey] ?? 'to_do';
  }

  private toListItem(issue: JiraIssue): JiraTaskListItem {
    const f = issue.fields ?? {};
    return {
      issue_key: issue.key,
      summary: f.summary ?? '',
      status: {
        name: f.status?.name ?? '',
        category: this.mapStatusCategory(f.status?.statusCategory?.key),
      },
      priority: f.priority
        ? { name: f.priority.name ?? '', icon_url: f.priority.iconUrl ?? null }
        : null,
      type: {
        name: f.issuetype?.name ?? '',
        icon_url: f.issuetype?.iconUrl ?? null,
      },
      assignee: f.assignee
        ? {
            display_name: f.assignee.displayName ?? '',
            email: f.assignee.emailAddress ?? null,
          }
        : null,
      due_date: f.duedate ?? null,
      updated_at: f.updated ?? '',
    };
  }

  /**
   * Loads the decrypted Jira credentials from M14 settings, throwing 400
   * when any required value is missing — see spec Business Rule 6
   * ("Missing credentials"). Private; controllers reach this via
   * `loadConfigForCaller()`.
   */
  private async loadConfig(): Promise<JiraConfig> {
    const config = await this.settings.getJiraConfig();
    if (!config) {
      throw new BadRequestException('Jira integration not configured');
    }
    return config;
  }

  /**
   * Public wrapper around `loadConfig` for use by controllers (which can
   * not reach private members). Keeps the throwing-on-missing-config
   * behavior centralised.
   */
  async loadConfigForCaller(): Promise<JiraConfig> {
    return this.loadConfig();
  }

  // ── US1: Admin test-connection ─────────────────────────────────────────

  /**
   * Tests reachability of the configured Jira project. When `suppliedConfig`
   * is provided, those credentials are used directly (no settings read,
   * nothing persisted) — supports the "test before save" admin UX (spec
   * Clarification #4 / Business Rule 2). When omitted, falls back to stored
   * credentials from M14 settings.
   *
   * Note: a 404 from Jira on the project endpoint indicates a bad
   * configuration (project key wrong, or service account can't see it),
   * not a missing user-facing resource — so we surface it as a
   * BadGatewayException with a descriptive message rather than a 404.
   */
  async testConnection(dto?: TestJiraConnectionDto): Promise<JiraConnectionTestResult> {
    const suppliedConfig: JiraConfig | undefined =
      dto?.jira_api_url
        ? {
            apiUrl: dto.jira_api_url,
            email: dto.jira_email!,
            apiToken: dto.jira_api_token!,
            projectKey: dto.jira_project_key!,
          }
        : undefined;
    const config = suppliedConfig ?? (await this.loadConfig());

    let project: JiraProjectResponse;
    try {
      project = await this.http.request<JiraProjectResponse>({
        method: 'GET',
        path: `/rest/api/3/project/${encodeURIComponent(config.projectKey)}`,
        config,
      });
    } catch (err) {
      // Re-map a NotFoundException (which JiraHttpClient throws for any 404)
      // to a more descriptive 502 since this endpoint's purpose is config
      // verification — a 404 here means the project key is invalid or
      // unreachable for the service account.
      if (err instanceof BadGatewayException) throw err;
      const status = (err as { status?: number }).status;
      if (status === 404) {
        throw new BadGatewayException(
          `Jira connection failed: project "${config.projectKey}" not accessible`,
        );
      }
      throw err;
    }

    return {
      project_name: project.name,
      project_key: project.key,
      server_info: 'Jira Cloud',
    };
  }

  // ── US2: Employee task list ────────────────────────────────────────────

  /**
   * Resolves the authenticated employee's email to a Jira `accountId`.
   *
   * Jira's user-search endpoint matches by **prefix** against displayName
   * and emailAddress, so we post-filter to entries whose `emailAddress`
   * exactly equals the employee's email (case-insensitive).
   *
   * Returns `null` when:
   *   - the employee email is null/empty
   *   - the user-search response contains no exact email match
   *   - the Jira user has email visibility hidden (GDPR — emailAddress null)
   *   - Jira returns a 4xx (treated as "no match" so the caller responds 200 [])
   */
  async resolveAccountId(email: string | null, config: JiraConfig): Promise<string | null> {
    if (!email) return null;

    let users: JiraUserSearchEntry[];
    try {
      users = await this.http.request<JiraUserSearchEntry[]>({
        method: 'GET',
        path: '/rest/api/3/user/search',
        config,
        query: { query: email },
      });
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status !== undefined && status >= 400 && status < 500) {
        // Permission or query issue from Jira — treat as "no match" so the
        // employee sees an empty list, not a 502 from a lookup.
        this.logger.warn(`User-search returned ${status}; treating as no match`);
        return null;
      }
      throw err;
    }

    const emailLower = email.toLowerCase();
    const match = users.find(
      (u) => typeof u.emailAddress === 'string' && u.emailAddress.toLowerCase() === emailLower,
    );
    return match?.accountId ?? null;
  }

  /**
   * Fetches the page of Jira issues matching the JQL `assignee = "{accountId}"
   * AND project = "{projectKey}"` plus optional status/sort/pagination filters.
   *
   * Uses Atlassian's `POST /rest/api/3/search/jql` (the replacement for the
   * deprecated `/search` endpoint per spec Clarification #6).
   */
  async searchTasks(
    filters: QueryJiraTasksDto,
    config: JiraConfig,
    accountId: string,
  ): Promise<{ items: JiraTaskListItem[]; nextPageToken: string | null }> {
    const status = filters.status ?? 'all';
    const sortBy = SORT_FIELD_MAP[filters.sort_by ?? 'updated'];
    const sortOrder = (filters.sort_order ?? 'desc').toUpperCase();
    const limit = filters.limit ?? 20;

    let jql = `assignee = "${accountId}" AND project = "${config.projectKey}"`;
    if (status !== 'all') {
      const cat = STATUS_FILTER_TO_CATEGORY[status];
      if (cat) jql += ` AND statusCategory = ${cat}`;
    }
    jql += ` ORDER BY ${sortBy} ${sortOrder}`;

    const body: {
      jql: string;
      maxResults: number;
      fields: string[];
      nextPageToken?: string;
    } = {
      jql,
      maxResults: limit,
      fields: SEARCH_FIELDS,
    };
    if (filters.next_page_token) body.nextPageToken = filters.next_page_token;

    const response = await this.http.request<JiraSearchJqlResponse>({
      method: 'POST',
      path: '/rest/api/3/search/jql',
      config,
      body,
    });

    const issues = response.issues ?? [];
    return {
      items: issues.map((i) => this.toListItem(i)),
      nextPageToken: response.nextPageToken ?? null,
    };
  }

  // ── US3: Task detail ───────────────────────────────────────────────────

  /**
   * Fetches a single Jira issue with full detail and the set of available
   * transitions for that issue's current workflow state. The two HTTP
   * calls are issued in parallel via `Promise.all`.
   */
  async getTaskDetail(issueKey: string, config: JiraConfig): Promise<JiraTaskDetail> {
    const [issue, transitions] = await Promise.all([
      this.http.request<JiraIssue>({
        method: 'GET',
        path: `/rest/api/3/issue/${encodeURIComponent(issueKey)}`,
        config,
        query: {
          fields:
            'summary,description,status,priority,issuetype,assignee,reporter,duedate,labels,created,updated',
        },
      }),
      this.http.request<JiraTransitionsResponse>({
        method: 'GET',
        path: `/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`,
        config,
      }),
    ]);

    const f = issue.fields ?? {};
    const list = this.toListItem(issue);

    const rawDescription = f.description ?? null;
    const adfDoc =
      rawDescription && typeof rawDescription === 'object' && rawDescription !== null
        ? (rawDescription as JiraAdfDocument)
        : null;
    const flattened = adfDoc ? adfToText(adfDoc) : null;

    const availableTransitions: JiraTransition[] = (transitions.transitions ?? []).map(
      (t) => ({ id: t.id, name: t.name }),
    );

    return {
      ...list,
      description: flattened,
      description_adf: adfDoc,
      reporter: f.reporter
        ? {
            display_name: f.reporter.displayName ?? '',
            email: f.reporter.emailAddress ?? null,
          }
        : null,
      labels: Array.isArray(f.labels) ? f.labels : [],
      available_transitions: availableTransitions,
      created_at: f.created ?? '',
    };
  }

  // ── US4: Execute transition ────────────────────────────────────────────

  /**
   * Triggers a Jira workflow transition for the issue. The transition id
   * must be one of the issue's currently-allowed transitions; if not,
   * Jira returns 400 which we re-map to 422 ("Invalid transition for this
   * issue") via the JiraHttpClient `onBadRequest` override.
   */
  async executeTransition(
    issueKey: string,
    transitionId: string,
    config: JiraConfig,
  ): Promise<{ issue_key: string; transition_id: string }> {
    await this.http.request<void>({
      method: 'POST',
      path: `/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`,
      config,
      body: { transition: { id: transitionId } },
      onBadRequest: () =>
        new UnprocessableEntityException('Invalid transition for this issue'),
    });

    return { issue_key: issueKey, transition_id: transitionId };
  }

  // ── Orchestration helpers for employee controller ──────────────────────

  async listTasks(
    employeeId: string,
    filters: QueryJiraTasksDto,
  ): Promise<{ items: JiraTaskListItem[]; nextPageToken: string | null }> {
    const config = await this.loadConfig();
    const email = await this.getEmployeeEmail(employeeId);
    const accountId = await this.resolveAccountId(email, config);
    if (accountId === null) return { items: [], nextPageToken: null };
    return this.searchTasks(filters, config, accountId);
  }

  async getTaskDetailForEmployee(issueKey: string): Promise<JiraTaskDetail> {
    const config = await this.loadConfig();
    return this.getTaskDetail(issueKey, config);
  }

  async executeTransitionForEmployee(
    issueKey: string,
    transitionId: string,
  ): Promise<{ issue_key: string; transition_id: string }> {
    const config = await this.loadConfig();
    return this.executeTransition(issueKey, transitionId, config);
  }
}
