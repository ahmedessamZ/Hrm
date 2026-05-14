import { ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AuthUser } from '../../auth/interfaces/auth-user.interface';

// TokenBlacklistService is injected by string token to avoid circular dependency
// (AzureModule → JwtAuthGuard which is in CommonModule). The service is
// provided globally by AzureModule so it resolves at runtime.
const TOKEN_BLACKLIST_SERVICE = 'TOKEN_BLACKLIST_SERVICE';

export { TOKEN_BLACKLIST_SERVICE };

interface BlacklistService {
  isBlacklisted(key: string): Promise<boolean>;
}

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKEN_BLACKLIST_SERVICE) private readonly blacklistService: BlacklistService | null,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) return true;

    const result = await super.canActivate(context);
    if (!result) return false;

    if (this.blacklistService) {
      const request = context.switchToHttp().getRequest<{ user: AuthUser }>();
      const user = request.user;

      if (await this.blacklistService.isBlacklisted(user.jti)) {
        throw new UnauthorizedException({ messageKey: 'auth.session_invalidated' });
      }
      if (await this.blacklistService.isBlacklisted(`user:${user.id}`)) {
        throw new UnauthorizedException({ messageKey: 'auth.session_invalidated' });
      }
    }

    return true;
  }
}
