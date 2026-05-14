import {
  Injectable,
  Logger,
  HttpException,
  BadGatewayException,
  GatewayTimeoutException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import type { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios';
import type { JiraConfig } from '../setting/setting.types';

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_RETRIES = 2;
const MAX_AGGREGATE_BACKOFF_MS = 8_000;
const RETRYABLE_STATUSES = new Set([429, 503]);

export type JiraHttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface JiraHttpRequestOptions<TBody = unknown> {
  method: JiraHttpMethod;
  path: string; // relative to JiraConfig.apiUrl, e.g. '/rest/api/3/project/HRM'
  config: JiraConfig;
  query?: Record<string, string | number | undefined>;
  body?: TBody;
  /**
   * Optional override for how an upstream 400 is mapped. `executeTransition`
   * uses this to convert "invalid transition" 400s into a 422 with a
   * descriptive message. If absent, 400s are mapped to BadGatewayException.
   */
  onBadRequest?: (responseData: unknown) => HttpException;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const parseRetryAfter = (header: unknown): number | null => {
  if (typeof header !== 'string') return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  // HTTP-date form is also valid but Jira always returns seconds; ignore.
  return null;
};

const jitter = (n: number): number => Math.round(n * (0.7 + Math.random() * 0.6));

@Injectable()
export class JiraHttpClient {
  private readonly logger = new Logger(JiraHttpClient.name);

  constructor(private readonly http: HttpService) {}

  async request<TResponse, TBody = unknown>(
    opts: JiraHttpRequestOptions<TBody>,
  ): Promise<TResponse> {
    const { method, path, config, query, body, onBadRequest } = opts;

    const auth = Buffer.from(`${config.email}:${config.apiToken}`).toString('base64');
    const url = `${config.apiUrl.replace(/\/$/, '')}${path}`;

    const axiosConfig: AxiosRequestConfig = {
      method,
      url,
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      params: query,
      data: body,
      timeout: DEFAULT_TIMEOUT_MS,
      // Don't throw on 4xx so we can map the response shape uniformly below.
      validateStatus: () => true,
    };

    let attempt = 0;
    let totalBackoff = 0;

    while (true) {
      attempt += 1;

      let response: AxiosResponse<TResponse>;
      try {
        response = await firstValueFrom(
          this.http.request<TResponse>(axiosConfig),
        );
      } catch (err) {
        // Network-level error (timeout, DNS, connection refused, etc.)
        const code = (err as AxiosError).code;
        if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
          throw new GatewayTimeoutException('Jira request timed out');
        }
        this.logger.error(
          `Jira ${method} ${path} network error (attempt ${attempt}): ${String(err)}`,
        );
        throw new BadGatewayException('Jira service unavailable');
      }

      const status = response.status;

      // Success — return the body (might be undefined for 204).
      if (status >= 200 && status < 300) {
        return response.data as TResponse;
      }

      // Retryable: 429 and 503 — back off and try again up to MAX_RETRIES.
      if (RETRYABLE_STATUSES.has(status) && attempt <= MAX_RETRIES) {
        const headerWait = parseRetryAfter(response.headers?.['retry-after']);
        const backoffWait = jitter(500 * 2 ** (attempt - 1));
        const wait = Math.max(
          0,
          Math.min(headerWait ?? backoffWait, MAX_AGGREGATE_BACKOFF_MS - totalBackoff),
        );

        this.logger.warn(
          `Jira ${method} ${path} → ${status} (attempt ${attempt}); retrying after ${wait}ms`,
        );
        totalBackoff += wait;
        if (wait > 0) await sleep(wait);
        continue;
      }

      // Non-retryable / retry exhausted — map to NestJS HttpException.
      this.throwMapped(status, response.headers, response.data, onBadRequest);
    }
  }

  private throwMapped(
    status: number,
    headers: Record<string, unknown> | undefined,
    data: unknown,
    onBadRequest: ((d: unknown) => HttpException) | undefined,
  ): never {
    if (status === 400 && onBadRequest) {
      throw onBadRequest(data);
    }

    if (status === 400) {
      throw new BadGatewayException('Jira service unavailable');
    }

    if (status === 401) {
      throw new BadGatewayException('Jira authentication failed');
    }
    if (status === 403) {
      throw new BadGatewayException('Insufficient Jira permissions');
    }
    if (status === 404) {
      throw new NotFoundException('Jira issue not found');
    }
    if (status === 429) {
      const retryAfter = headers?.['retry-after'];
      // Throw a 429 with the Retry-After header preserved so the global
      // exception filter can pass it through to the client.
      throw new HttpException(
        retryAfter !== undefined
          ? {
              message: 'Jira rate limit exceeded, try again later',
              headers: { 'Retry-After': String(retryAfter) },
            }
          : { message: 'Jira rate limit exceeded, try again later' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (status >= 500 && status < 600) {
      throw new BadGatewayException('Jira service unavailable');
    }

    throw new BadGatewayException('Jira service unavailable');
  }
}
