import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FcmService implements OnModuleInit {
  private readonly logger = new Logger(FcmService.name);
  private initialized = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) {
      this.logger.warn('FIREBASE_SERVICE_ACCOUNT_JSON not set — FCM push notifications disabled');
      return;
    }
    try {
      const serviceAccount = JSON.parse(raw);
      if (!admin.apps.length) {
        admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
      }
      this.initialized = true;
      this.logger.log('Firebase Admin SDK initialized');
    } catch (err) {
      this.logger.error('Failed to initialize Firebase Admin SDK', err);
    }
  }

  async sendMulticast(
    employeeIds: string[],
    payload: { title: string; body: string; data?: Record<string, string> },
  ): Promise<void> {
    if (!this.initialized) return;
    if (employeeIds.length === 0) return;

    const tokens = await this.prisma.deviceToken.findMany({
      where: { employeeId: { in: employeeIds } },
      select: { id: true, token: true },
    });

    if (tokens.length === 0) return;

    const FCM_BATCH_SIZE = 500;
    const successIds: string[] = [];

    for (let i = 0; i < tokens.length; i += FCM_BATCH_SIZE) {
      const batch = tokens.slice(i, i + FCM_BATCH_SIZE);
      const message: admin.messaging.MulticastMessage = {
        tokens: batch.map((t) => t.token),
        notification: { title: payload.title, body: payload.body },
        data: payload.data ?? {},
      };

      const response = await admin.messaging().sendEachForMulticast(message);
      response.responses.forEach((res, idx) => {
        if (res.success) {
          successIds.push(batch[idx].id);
        } else {
          this.logger.warn(`FCM send failed for token ${batch[idx].id}: ${res.error?.message}`);
        }
      });
    }

    if (successIds.length > 0) {
      await this.prisma.deviceToken.updateMany({
        where: { id: { in: successIds } },
        data: { lastUsedAt: new Date() },
      });
    }
  }
}
