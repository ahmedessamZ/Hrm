import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JiraService } from '../jira.service';
import type { JiraHttpClient } from '../jira-http.client';
import type { SettingService } from '../../setting/setting.service';
import type { PrismaService } from '../../prisma/prisma.service';
import type { JiraConfig } from '../../setting/setting.types';
import type { TestJiraConnectionDto } from '@hrm/dto';

const fakeStored: JiraConfig = {
  apiUrl: 'https://co.atlassian.net',
  email: 'svc@co.com',
  apiToken: 'stored-token',
  projectKey: 'HRM',
};

const fakeSupplied: TestJiraConnectionDto = {
  jira_api_url: 'https://other.atlassian.net',
  jira_email: 'other@co.com',
  jira_api_token: 'supplied-token',
  jira_project_key: 'OTH',
};

const fakeSuppliedConfig: JiraConfig = {
  apiUrl: 'https://other.atlassian.net',
  email: 'other@co.com',
  apiToken: 'supplied-token',
  projectKey: 'OTH',
};

const makeService = () => {
  const http = { request: jest.fn() };
  const settings = { getJiraConfig: jest.fn() };
  const prisma = {
    employee: { findUnique: jest.fn() },
  };
  const service = new JiraService(
    http as unknown as JiraHttpClient,
    settings as unknown as SettingService,
    prisma as unknown as PrismaService,
  );
  return { service, http, settings, prisma };
};

describe('JiraService', () => {
  // ── US1: testConnection ────────────────────────────────────────────────

  describe('testConnection', () => {
    it('uses suppliedConfig directly without reading stored settings', async () => {
      const { service, http, settings } = makeService();
      http.request.mockResolvedValue({ name: 'Other Project', key: 'OTH' });

      const result = await service.testConnection(fakeSupplied);

      expect(settings.getJiraConfig).not.toHaveBeenCalled();
      expect(http.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'GET',
          path: '/rest/api/3/project/OTH',
          config: fakeSuppliedConfig,
        }),
      );
      expect(result).toEqual({
        project_name: 'Other Project',
        project_key: 'OTH',
        server_info: 'Jira Cloud',
      });
    });

    it('falls back to stored credentials when no arg is supplied', async () => {
      const { service, http, settings } = makeService();
      settings.getJiraConfig.mockResolvedValue(fakeStored);
      http.request.mockResolvedValue({ name: 'HRM Project', key: 'HRM' });

      const result = await service.testConnection();

      expect(settings.getJiraConfig).toHaveBeenCalled();
      expect(http.request.mock.calls[0][0].config).toBe(fakeStored);
      expect(result.project_key).toBe('HRM');
    });

    it('throws 400 when no arg is supplied AND no stored credentials exist', async () => {
      const { service, settings } = makeService();
      settings.getJiraConfig.mockResolvedValue(null);

      await expect(service.testConnection()).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.testConnection()).rejects.toMatchObject({
        message: 'Jira integration not configured',
      });
    });

    it('propagates 502 from JiraHttpClient (auth failure → 502)', async () => {
      const { service, http } = makeService();
      http.request.mockRejectedValue(new BadGatewayException('Jira authentication failed'));

      await expect(service.testConnection(fakeSupplied)).rejects.toBeInstanceOf(BadGatewayException);
    });

    it('propagates 504 from JiraHttpClient (timeout)', async () => {
      const { service, http } = makeService();
      http.request.mockRejectedValue(new GatewayTimeoutException('Jira request timed out'));

      await expect(service.testConnection(fakeSupplied)).rejects.toBeInstanceOf(GatewayTimeoutException);
    });

    it('re-maps a NotFoundException (404 from Jira project endpoint) to 502 with descriptive message', async () => {
      const { service, http } = makeService();
      const notFound = Object.assign(new Error('Jira issue not found'), { status: 404 });
      http.request.mockRejectedValue(notFound);

      const promise = service.testConnection(fakeSupplied);
      await expect(promise).rejects.toBeInstanceOf(BadGatewayException);
      await expect(promise).rejects.toMatchObject({
        message: expect.stringContaining('OTH'),
      });
    });
  });

  // ── US2: resolveAccountId ──────────────────────────────────────────────

  describe('resolveAccountId', () => {
    it('returns null synchronously when email is null', async () => {
      const { service, http } = makeService();
      const result = await service.resolveAccountId(null, fakeStored);
      expect(result).toBeNull();
      expect(http.request).not.toHaveBeenCalled();
    });

    it('returns null synchronously when email is empty string', async () => {
      const { service, http } = makeService();
      const result = await service.resolveAccountId('', fakeStored);
      expect(result).toBeNull();
      expect(http.request).not.toHaveBeenCalled();
    });

    it('returns the accountId of the user with matching email', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue([
        { accountId: '111', emailAddress: 'someone-else@co.com', displayName: 'Else' },
        { accountId: '222', emailAddress: 'ahmed@co.com', displayName: 'Ahmed' },
      ]);
      const result = await service.resolveAccountId('ahmed@co.com', fakeStored);
      expect(result).toBe('222');
      expect(http.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'GET',
          path: '/rest/api/3/user/search',
          query: { query: 'ahmed@co.com' },
        }),
      );
    });

    it('matches case-insensitively on email', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue([
        { accountId: '333', emailAddress: 'AHMED@CO.COM', displayName: 'Ahmed' },
      ]);
      const result = await service.resolveAccountId('ahmed@co.com', fakeStored);
      expect(result).toBe('333');
    });

    it('returns null when no entry exact-matches the email (prefix-only matches filtered out)', async () => {
      const { service, http } = makeService();
      // Jira returns two prefix matches but neither is exact-equal to 'ahmed@co.com'.
      http.request.mockResolvedValue([
        { accountId: '444', emailAddress: 'ahmed@other.com', displayName: 'Ahmed Other' },
        { accountId: '555', emailAddress: 'ahmed.helper@co.com', displayName: 'Helper' },
      ]);
      const result = await service.resolveAccountId('ahmed@co.com', fakeStored);
      expect(result).toBeNull();
    });

    it('returns null when Jira nullifies emailAddress (GDPR privacy)', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue([
        { accountId: '666', emailAddress: null, displayName: 'Hidden' },
      ]);
      const result = await service.resolveAccountId('ahmed@co.com', fakeStored);
      expect(result).toBeNull();
    });

    it('returns null when Jira responds with a 4xx (treated as no-match)', async () => {
      const { service, http } = makeService();
      const forbidden = new ForbiddenException('Browse users denied');
      Object.assign(forbidden, { status: 403 });
      http.request.mockRejectedValue(forbidden);

      const result = await service.resolveAccountId('ahmed@co.com', fakeStored);
      expect(result).toBeNull();
    });
  });

  // ── US2: searchTasks ───────────────────────────────────────────────────

  describe('searchTasks', () => {
    const config = fakeStored;
    const accountId = 'acc-1';

    const fakeJiraIssue = (overrides: Record<string, unknown> = {}) => ({
      key: 'HRM-123',
      fields: {
        summary: 'Implement feature',
        status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
        priority: { name: 'High', iconUrl: 'https://co.atlassian.net/icons/high.svg' },
        issuetype: { name: 'Story', iconUrl: 'https://co.atlassian.net/icons/story.svg' },
        assignee: { displayName: 'Ahmed', emailAddress: 'ahmed@co.com' },
        duedate: '2026-04-30',
        updated: '2026-04-25T10:00:00.000Z',
        created: '2026-04-01T08:00:00.000Z',
        ...overrides,
      },
    });

    it('builds the expected JQL with quoted accountId and project, default status=all', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue({ issues: [], nextPageToken: null });

      await service.searchTasks(
        { status: 'all', sort_by: 'updated', sort_order: 'desc', limit: 20 },
        config,
        accountId,
      );

      expect(http.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: '/rest/api/3/search/jql',
        }),
      );
      const body = http.request.mock.calls[0][0].body;
      expect(body.jql).toBe(
        `assignee = "${accountId}" AND project = "${config.projectKey}" ORDER BY updated DESC`,
      );
      expect(body.maxResults).toBe(20);
      expect(body.fields).toContain('summary');
    });

    it('appends statusCategory filter when status !== all', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue({ issues: [] });

      await service.searchTasks(
        { status: 'in_progress', sort_by: 'updated', sort_order: 'desc', limit: 20 },
        config,
        accountId,
      );

      const body = http.request.mock.calls[0][0].body;
      expect(body.jql).toContain('AND statusCategory = "In Progress"');
    });

    it('forwards next_page_token to Jira when supplied', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue({ issues: [] });

      await service.searchTasks(
        {
          status: 'all',
          sort_by: 'updated',
          sort_order: 'desc',
          limit: 10,
          next_page_token: 'abc',
        },
        config,
        accountId,
      );

      const body = http.request.mock.calls[0][0].body;
      expect(body.nextPageToken).toBe('abc');
    });

    it('maps a Jira issue to JiraTaskListItem with status category translated', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue({
        issues: [fakeJiraIssue()],
        nextPageToken: 'next-cursor',
      });

      const { items, nextPageToken } = await service.searchTasks(
        { status: 'all', sort_by: 'updated', sort_order: 'desc', limit: 20 },
        config,
        accountId,
      );

      expect(items).toEqual([
        {
          issue_key: 'HRM-123',
          summary: 'Implement feature',
          status: { name: 'In Progress', category: 'in_progress' },
          priority: { name: 'High', icon_url: 'https://co.atlassian.net/icons/high.svg' },
          type: { name: 'Story', icon_url: 'https://co.atlassian.net/icons/story.svg' },
          assignee: { display_name: 'Ahmed', email: 'ahmed@co.com' },
          due_date: '2026-04-30',
          updated_at: '2026-04-25T10:00:00.000Z',
        },
      ]);
      expect(nextPageToken).toBe('next-cursor');
    });

    it('falls back to to_do for unknown statusCategory keys', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue({
        issues: [
          fakeJiraIssue({
            status: { name: 'Strange', statusCategory: { key: 'mystery' } },
          }),
        ],
      });
      const { items } = await service.searchTasks(
        { status: 'all', sort_by: 'updated', sort_order: 'desc', limit: 20 },
        config,
        accountId,
      );
      expect(items[0].status.category).toBe('to_do');
    });

    it('returns nextPageToken null when Jira omits it (last page)', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue({ issues: [] });
      const { nextPageToken } = await service.searchTasks(
        { status: 'all', sort_by: 'updated', sort_order: 'desc', limit: 20 },
        config,
        accountId,
      );
      expect(nextPageToken).toBeNull();
    });

    it('propagates a 429 from Jira (retry exhausted)', async () => {
      const { service, http } = makeService();
      http.request.mockRejectedValue(
        new HttpException('Jira rate limit exceeded, try again later', HttpStatus.TOO_MANY_REQUESTS),
      );
      await expect(
        service.searchTasks(
          { status: 'all', sort_by: 'updated', sort_order: 'desc', limit: 20 },
          config,
          accountId,
        ),
      ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    });
  });

  describe('getEmployeeEmail', () => {
    it('returns the employee email by id', async () => {
      const { service, prisma } = makeService();
      prisma.employee.findUnique.mockResolvedValue({ email: 'who@co.com' });
      const result = await service.getEmployeeEmail('emp-1');
      expect(result).toBe('who@co.com');
    });

    it('returns null when the employee row is missing', async () => {
      const { service, prisma } = makeService();
      prisma.employee.findUnique.mockResolvedValue(null);
      const result = await service.getEmployeeEmail('emp-1');
      expect(result).toBeNull();
    });
  });

  // ── US3: getTaskDetail ─────────────────────────────────────────────────

  describe('getTaskDetail', () => {
    const config = fakeStored;
    const adfDescription = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Implement login.' }],
        },
      ],
    };

    const issueResponse = {
      key: 'HRM-123',
      fields: {
        summary: 'Implement auth',
        description: adfDescription,
        status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
        priority: { name: 'High', iconUrl: 'https://co.atlassian.net/p.svg' },
        issuetype: { name: 'Story', iconUrl: 'https://co.atlassian.net/s.svg' },
        assignee: { displayName: 'Ahmed', emailAddress: 'ahmed@co.com' },
        reporter: { displayName: 'PM', emailAddress: 'pm@co.com' },
        duedate: '2026-04-30',
        labels: ['backend', 'auth'],
        created: '2026-04-01T08:00:00.000Z',
        updated: '2026-04-25T10:00:00.000Z',
      },
    };

    const transitionsResponse = {
      transitions: [
        { id: '31', name: 'Done' },
        { id: '21', name: 'To Do' },
      ],
    };

    it('returns the documented JiraTaskDetail shape', async () => {
      const { service, http } = makeService();
      http.request
        .mockResolvedValueOnce(issueResponse)
        .mockResolvedValueOnce(transitionsResponse);

      const result = await service.getTaskDetail('HRM-123', config);

      expect(result.issue_key).toBe('HRM-123');
      expect(result.summary).toBe('Implement auth');
      expect(result.description).toBe('Implement login.');
      expect(result.description_adf).toEqual(adfDescription);
      expect(result.reporter).toEqual({ display_name: 'PM', email: 'pm@co.com' });
      expect(result.labels).toEqual(['backend', 'auth']);
      expect(result.available_transitions).toEqual([
        { id: '31', name: 'Done' },
        { id: '21', name: 'To Do' },
      ]);
      expect(result.created_at).toBe('2026-04-01T08:00:00.000Z');
      expect(result.status.category).toBe('in_progress');
    });

    it('issues issue + transitions calls in parallel (not awaited sequentially)', async () => {
      const { service, http } = makeService();
      // Make the first call slow; second should be requested before first resolves.
      let secondRequestedBeforeFirstResolved = false;
      let firstResolved = false;

      http.request.mockImplementation((opts: { path: string }) => {
        if (opts.path.endsWith('/transitions')) {
          if (!firstResolved) secondRequestedBeforeFirstResolved = true;
          return Promise.resolve(transitionsResponse);
        }
        return new Promise((resolve) =>
          setTimeout(() => {
            firstResolved = true;
            resolve(issueResponse);
          }, 10),
        );
      });

      await service.getTaskDetail('HRM-123', config);
      expect(secondRequestedBeforeFirstResolved).toBe(true);
    });

    it('returns description=null and description_adf=null when issue has no description', async () => {
      const { service, http } = makeService();
      http.request
        .mockResolvedValueOnce({ ...issueResponse, fields: { ...issueResponse.fields, description: null } })
        .mockResolvedValueOnce(transitionsResponse);

      const result = await service.getTaskDetail('HRM-123', config);
      expect(result.description).toBeNull();
      expect(result.description_adf).toBeNull();
    });

    it('propagates a NotFoundException from the issue call (404)', async () => {
      const { service, http } = makeService();
      const notFound = Object.assign(new Error('Jira issue not found'), { status: 404 });
      http.request.mockRejectedValue(notFound);

      await expect(service.getTaskDetail('HRM-999', config)).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  // ── US4: executeTransition ─────────────────────────────────────────────

  describe('executeTransition', () => {
    const config = fakeStored;

    it('POSTs the transition body to the correct path and returns the echo payload', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue(undefined);

      const result = await service.executeTransition('HRM-123', '31', config);

      expect(http.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: '/rest/api/3/issue/HRM-123/transitions',
          body: { transition: { id: '31' } },
        }),
      );
      // The call also passes an onBadRequest override (per US4 task).
      expect(http.request.mock.calls[0][0].onBadRequest).toBeDefined();
      expect(result).toEqual({ issue_key: 'HRM-123', transition_id: '31' });
    });

    it('passes an onBadRequest mapper that surfaces 422 with the documented message', async () => {
      const { service, http } = makeService();
      http.request.mockResolvedValue(undefined);

      await service.executeTransition('HRM-123', '31', config);

      const onBadRequest = http.request.mock.calls[0][0].onBadRequest as (
        d: unknown,
      ) => Error;
      const exc = onBadRequest({ errorMessages: ['x'] });
      expect((exc as { status?: number }).status).toBe(422);
      expect((exc as Error).message).toBe('Invalid transition for this issue');
    });

    it('propagates a 404 from JiraHttpClient (issue does not exist)', async () => {
      const { service, http } = makeService();
      const notFound = Object.assign(new Error('Jira issue not found'), { status: 404 });
      http.request.mockRejectedValue(notFound);

      await expect(
        service.executeTransition('HRM-999', '31', config),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('propagates 502 on auth failure', async () => {
      const { service, http } = makeService();
      http.request.mockRejectedValue(new BadGatewayException('Jira authentication failed'));
      await expect(
        service.executeTransition('HRM-123', '31', config),
      ).rejects.toBeInstanceOf(BadGatewayException);
    });
  });
});
