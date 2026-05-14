import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Client } from '@microsoft/microsoft-graph-client';
import { ClientSecretCredential } from '@azure/identity';
import { TokenCredentialAuthenticationProvider } from '@microsoft/microsoft-graph-client/authProviders/azureTokenCredentials/index.js';
import { AzureSettingsService } from './azure-settings.service';

export interface GraphUser {
  id: string;
  displayName: string;
  userPrincipalName: string;
  accountEnabled: boolean;
  givenName?: string;
  surname?: string;
  usageLocation?: string;
  assignedLicenses?: Array<{ skuId: string }>;
}

export interface CreateUserPayload {
  displayName: string;
  userPrincipalName: string;
  givenName?: string;
  surname?: string;
  usageLocation?: string;
  mailNickname: string;
  accountEnabled: boolean;
  passwordProfile: {
    password: string;
    forceChangePasswordNextSignIn: boolean;
  };
}

export interface LicenseSku {
  skuId: string;
  skuPartNumber: string;
  displayName?: string;
  prepaidUnits: { enabled: number };
  consumedUnits: number;
}

export interface SharedMailbox {
  id: string;
  displayName: string;
  mail: string;
}

@Injectable()
export class AzureGraphService {
  private readonly logger = new Logger(AzureGraphService.name);

  constructor(private readonly settingsService: AzureSettingsService) {}

  private async getClient(): Promise<Client> {
    const config = await this.settingsService.getAzureConfig();
    if (!config) {
      throw new BadRequestException({ messageKey: 'azure.settings_not_configured' });
    }

    const credential = new ClientSecretCredential(config.tenantId, config.clientId, config.clientSecret);
    const authProvider = new TokenCredentialAuthenticationProvider(credential, {
      scopes: ['https://graph.microsoft.com/.default'],
    });

    return Client.initWithMiddleware({ authProvider });
  }

  private async withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (err: unknown) {
        const graphErr = err as { statusCode?: number; responseHeaders?: Record<string, string> };
        if (graphErr.statusCode === 429 && attempt < maxAttempts) {
          const retryAfter = parseInt(graphErr.responseHeaders?.['retry-after'] ?? '5', 10);
          this.logger.warn(`Graph 429 — retrying in ${retryAfter}s (attempt ${attempt}/${maxAttempts})`);
          await new Promise((r) => setTimeout(r, retryAfter * 1000));
        } else {
          throw err;
        }
      }
    }
    throw new Error('withRetry: unreachable');
  }

  async getUser(objectId: string): Promise<GraphUser> {
    const client = await this.getClient();
    return this.withRetry(() =>
      client.api(`/users/${objectId}`).select('id,displayName,userPrincipalName,accountEnabled,givenName,surname,usageLocation,assignedLicenses').get() as Promise<GraphUser>,
    );
  }

  async createUser(payload: CreateUserPayload): Promise<{ id: string; userPrincipalName: string }> {
    const client = await this.getClient();
    return this.withRetry(() =>
      client.api('/users').post(payload) as Promise<{ id: string; userPrincipalName: string }>,
    );
  }

  async updateUser(objectId: string, patch: Record<string, unknown>): Promise<void> {
    const client = await this.getClient();
    await this.withRetry(() => client.api(`/users/${objectId}`).patch(patch));
  }

  async assignLicenses(
    objectId: string,
    addSkuIds: string[],
    removeSkuIds: string[],
  ): Promise<void> {
    const client = await this.getClient();
    await this.withRetry(() =>
      client.api(`/users/${objectId}/assignLicense`).post({
        addLicenses: addSkuIds.map((skuId) => ({ skuId })),
        removeLicenses: removeSkuIds,
      }),
    );
  }

  async setManager(objectId: string, managerObjectId: string): Promise<void> {
    const client = await this.getClient();
    await this.withRetry(() =>
      client.api(`/users/${objectId}/manager/$ref`).put({
        '@odata.id': `https://graph.microsoft.com/v1.0/users/${managerObjectId}`,
      }),
    );
  }

  async removeManager(objectId: string): Promise<void> {
    const client = await this.getClient();
    await this.withRetry(() => client.api(`/users/${objectId}/manager/$ref`).delete());
  }

  async getManager(objectId: string): Promise<string | null> {
    const client = await this.getClient();
    try {
      const manager = await this.withRetry(
        () => client.api(`/users/${objectId}/manager`).select('id').get() as Promise<{ id: string }>,
      );
      return manager?.id ?? null;
    } catch (err: unknown) {
      const graphErr = err as { statusCode?: number };
      if (graphErr.statusCode === 404) return null;
      throw err;
    }
  }

  async listDirectReports(objectId: string): Promise<Array<{ id: string; userPrincipalName: string; displayName: string }>> {
    const client = await this.getClient();
    const result = await this.withRetry(
      () =>
        client
          .api(`/users/${objectId}/directReports`)
          .select('id,userPrincipalName,displayName')
          .get() as Promise<{ value: Array<{ id: string; userPrincipalName: string; displayName: string }> }>,
    );
    return result.value ?? [];
  }

  async listUsers(search?: string, accountEnabled?: boolean): Promise<GraphUser[]> {
    const client = await this.getClient();
    let req = client.api('/users').select('id,displayName,userPrincipalName,accountEnabled').top(999);
    if (accountEnabled !== undefined) {
      req = req.filter(`accountEnabled eq ${accountEnabled}`);
    }
    if (search) {
      req = req.search(`"displayName:${search}" OR "userPrincipalName:${search}"`).header('ConsistencyLevel', 'eventual');
    }
    const result = await this.withRetry(() => req.get() as Promise<{ value: GraphUser[] }>);
    return result.value ?? [];
  }

  async listSubscribedSkus(): Promise<LicenseSku[]> {
    const client = await this.getClient();
    const result = await this.withRetry(
      () => client.api('/subscribedSkus').get() as Promise<{ value: LicenseSku[] }>,
    );
    return result.value ?? [];
  }

  async listSharedMailboxes(): Promise<SharedMailbox[]> {
    const client = await this.getClient();
    const result = await this.withRetry(
      () =>
        client
          .api('/users')
          .filter("userType eq 'Member' and mailboxSettings/userPurpose eq 'shared'")
          .select('id,displayName,mail')
          .get() as Promise<{ value: SharedMailbox[] }>,
    );
    return result.value ?? [];
  }

  async setMailboxForwarding(objectId: string, forwardingSmtpAddress: string): Promise<void> {
    const client = await this.getClient();
    await this.withRetry(() =>
      client.api(`/users/${objectId}/mailboxSettings`).patch({
        forwardingSmtpAddress,
        automaticRepliesSetting: undefined,
        deliverToMailboxAndForward: false,
      }),
    );
  }

  async testConnection(): Promise<string> {
    const client = await this.getClient();
    const result = await this.withRetry(
      () => client.api('/organization').select('displayName').get() as Promise<{ value: Array<{ displayName: string }> }>,
    );
    return result.value?.[0]?.displayName ?? 'Unknown Tenant';
  }
}
