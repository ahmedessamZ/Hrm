import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateId, type IdStrategy } from './generate-id';
import type { EnvConfig } from '../../config/env.validation';

@Injectable()
export class IdGeneratorService {
  private readonly strategy: IdStrategy;

  constructor(config: ConfigService<EnvConfig>) {
    this.strategy = config.get('ID_STRATEGY', { infer: true }) as IdStrategy;
  }

  generate(): string {
    return generateId(this.strategy);
  }
}
