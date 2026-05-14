import { of } from 'rxjs';
import { HttpService } from '@nestjs/axios';
import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { AxiosError, AxiosResponse } from 'axios';
import { JiraHttpClient } from '../jira-http.client';
import type { JiraConfig } from '../../setting/setting.types';

const fakeConfig: JiraConfig = {
  apiUrl: 'https://co.atlassian.net',
  email: 'svc@co.com',
  apiToken: 'tok',
  projectKey: 'HRM',
};

const okResponse = <T>(status: number, data: T, headers: Record<string, string> = {}): AxiosResponse<T> =>
  ({
    status,
    statusText: 'X',
    headers,
    data,
    config: {} as never,
  }) as AxiosResponse<T>;

describe('JiraHttpClient', () => {
  let http: { request: jest.Mock };
  let client: JiraHttpClient;

  beforeEach(() => {
    http = { request: jest.fn() };
    client = new JiraHttpClient(http as unknown as HttpService);
  });

  describe('happy path', () => {
    it('returns response.data on 2xx', async () => {
      http.request.mockReturnValue(of(okResponse(200, { ok: true })));
      const result = await client.request<{ ok: boolean }>({
        method: 'GET',
        path: '/rest/api/3/project/HRM',
        config: fakeConfig,
      });
      expect(result).toEqual({ ok: true });
    });

    it('builds Basic auth header from email:token', async () => {
      http.request.mockReturnValue(of(okResponse(200, {})));
      await client.request({
        method: 'GET',
        path: '/rest/api/3/project/HRM',
        config: fakeConfig,
      });
      const callArgs = http.request.mock.calls[0][0];
      const expected = Buffer.from('svc@co.com:tok').toString('base64');
      expect(callArgs.headers.Authorization).toBe(`Basic ${expected}`);
    });

    it('joins apiUrl + path correctly even with trailing slash on apiUrl', async () => {
      http.request.mockReturnValue(of(okResponse(200, {})));
      await client.request({
        method: 'GET',
        path: '/rest/api/3/project/HRM',
        config: { ...fakeConfig, apiUrl: 'https://co.atlassian.net/' },
      });
      const url = http.request.mock.calls[0][0].url;
      expect(url).toBe('https://co.atlassian.net/rest/api/3/project/HRM');
    });
  });

  describe('error mapping (research.md R7)', () => {
    it.each([
      [401, 'Jira authentication failed', BadGatewayException],
      [403, 'Insufficient Jira permissions', BadGatewayException],
      [500, 'Jira service unavailable', BadGatewayException],
      [502, 'Jira service unavailable', BadGatewayException],
      [504, 'Jira service unavailable', BadGatewayException],
    ])('maps Jira %i → %s (BadGatewayException)', async (status, message, ExceptionClass) => {
      http.request.mockReturnValue(of(okResponse(status as number, { errorMessages: ['x'] })));
      await expect(
        client.request({ method: 'GET', path: '/x', config: fakeConfig }),
      ).rejects.toMatchObject({ message, status: HttpStatus.BAD_GATEWAY });
      await expect(
        client.request({ method: 'GET', path: '/x', config: fakeConfig }),
      ).rejects.toBeInstanceOf(ExceptionClass);
    });

    it('maps Jira 404 → NotFoundException("Jira issue not found")', async () => {
      http.request.mockReturnValue(of(okResponse(404, {})));
      await expect(
        client.request({ method: 'GET', path: '/x', config: fakeConfig }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        client.request({ method: 'GET', path: '/x', config: fakeConfig }),
      ).rejects.toMatchObject({ message: 'Jira issue not found' });
    });

    it('maps timeout (ECONNABORTED) → GatewayTimeoutException', async () => {
      const err = new Error('timeout') as AxiosError;
      (err as AxiosError).code = 'ECONNABORTED';
      http.request.mockImplementation(() => {
        throw err;
      });
      await expect(
        client.request({ method: 'GET', path: '/x', config: fakeConfig }),
      ).rejects.toBeInstanceOf(GatewayTimeoutException);
    });

    it('uses onBadRequest override for 400 when supplied', async () => {
      http.request.mockReturnValue(of(okResponse(400, { errorMessages: ['Transition Id 99 is not valid'] })));
      await expect(
        client.request({
          method: 'POST',
          path: '/x',
          config: fakeConfig,
          onBadRequest: () => new UnprocessableEntityException('Invalid transition for this issue'),
        }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('uses default 400 → BadGatewayException when no onBadRequest is provided', async () => {
      http.request.mockReturnValue(of(okResponse(400, {})));
      await expect(
        client.request({ method: 'POST', path: '/x', config: fakeConfig }),
      ).rejects.toBeInstanceOf(BadGatewayException);
    });
  });

  describe('429 retry behavior', () => {
    it('retries on 429 with Retry-After: 0 and succeeds', async () => {
      http.request
        .mockReturnValueOnce(of(okResponse(429, { error: 'limit' }, { 'retry-after': '0' })))
        .mockReturnValueOnce(of(okResponse(200, { items: [] })));
      const result = await client.request<{ items: unknown[] }>({
        method: 'GET',
        path: '/x',
        config: fakeConfig,
      });
      expect(result.items).toEqual([]);
      expect(http.request).toHaveBeenCalledTimes(2);
    });

    it('surfaces 429 after max retries exhausted', async () => {
      http.request.mockReturnValue(of(okResponse(429, {}, { 'retry-after': '0' })));
      const promise = client.request({
        method: 'GET',
        path: '/x',
        config: fakeConfig,
      });
      await expect(promise).rejects.toBeInstanceOf(HttpException);
      await expect(promise).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
      // Initial attempt + MAX_RETRIES = 3 total
      expect(http.request).toHaveBeenCalledTimes(3);
    });

    it('attaches the Retry-After header to the surfaced 429', async () => {
      http.request.mockReturnValue(of(okResponse(429, {}, { 'retry-after': '0' })));
      try {
        await client.request({ method: 'GET', path: '/x', config: fakeConfig });
        fail('expected rejection');
      } catch (err) {
        const httpExc = err as HttpException;
        const body = httpExc.getResponse() as { message: string; headers?: Record<string, string> };
        expect(body.headers).toBeDefined();
        expect(body.headers!['Retry-After']).toBe('0');
      }
    });
  });

  describe('503 retry behavior', () => {
    it('retries on 503 and recovers on success', async () => {
      http.request
        .mockReturnValueOnce(of(okResponse(503, {}, { 'retry-after': '0' })))
        .mockReturnValueOnce(of(okResponse(200, { ok: true })));
      const result = await client.request<{ ok: boolean }>({
        method: 'GET',
        path: '/x',
        config: fakeConfig,
      });
      expect(result.ok).toBe(true);
    });
  });
});
