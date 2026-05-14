# Research: M01 — Project Setup & Monorepo Foundation

**Date**: 2026-04-09  
**Phase**: 0 — Outline & Research

---

## 1. Turborepo Task Pipeline

**Decision**: Use `^build` dependency for `build` and `test`; `lint` runs independently; `dev` is persistent with no cache.

```json
{
  "tasks": {
    "dev":       { "cache": false, "persistent": true },
    "build":     { "dependsOn": ["^build"], "outputs": ["dist/**", ".next/**"] },
    "lint":      { "dependsOn": ["^build"] },
    "test":      { "dependsOn": ["^build"] },
    "db:migrate": { "cache": false },
    "db:seed":   { "cache": false }
  }
}
```

**Rationale**: `^build` ensures internal packages (`@hrm/types`, `@hrm/dto`, `@hrm/config`) are compiled before any app that imports them. `lint` needs packages built so TypeScript can resolve imports. `dev` must not be cached — persistent dev servers need live reload.

**Alternatives considered**: `"test": { "dependsOn": ["lint", "^build"] }` to enforce lint-before-test was rejected — unnecessary sequencing that slows CI with no correctness benefit.

---

## 2. ZodValidationPipe Pattern

**Decision**: Custom inline pipe injected per-route, not globally. Uses `safeParse()` + `UnprocessableEntityException` with field-level errors.

```typescript
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private schema: ZodSchema) {}

  transform(value: unknown) {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const errors: Record<string, string[]> = {};
      result.error.errors.forEach(err => {
        const field = err.path.join('.') || 'root';
        errors[field] = [...(errors[field] ?? []), err.message];
      });
      throw new UnprocessableEntityException({ message: 'Validation failed', errors });
    }
    return result.data;
  }
}
```

**Rationale**: Per-route injection allows different schemas per endpoint. `safeParse` returns structured errors without throwing, enabling field-level extraction into `Record<string, string[]>` matching the `HttpExceptionFilter` contract. 422 is the correct semantic status for validation errors.

**Alternatives considered**: `nestjs-zod` package — rejected to avoid adding an extra dependency for something trivially implementable. Global `APP_PIPE` — rejected because different routes need different schemas.

---

## 3. PrismaService Pattern

**Decision**: Extend `PrismaClient` directly, implement `OnModuleInit`/`OnModuleDestroy`, export from a `@Global()` `PrismaModule`.

```typescript
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
```

**Rationale**: Extending `PrismaClient` exposes all Prisma query methods directly on the service — no delegation layer needed. `@Global()` means any module can inject `PrismaService` without importing `PrismaModule`. Singleton via DI prevents multiple client instances.

**Alternatives considered**: `@nestjs-modules/prisma` package — rejected to keep dependency surface minimal. Separate `DatabaseModule` — unnecessary abstraction for a single DB deployment.

---

## 4. LoggingInterceptor Pattern

**Decision**: Use `tap()` from RxJS to observe the response stream. Log `METHOD PATH STATUS DURATIONms`. Never log request body or headers.

```typescript
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<any> {
    const req = ctx.switchToHttp().getRequest();
    const { method, url } = req;
    const start = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const status = ctx.switchToHttp().getResponse().statusCode;
          this.logger.log(`${method} ${url} ${status} ${Date.now() - start}ms`);
        },
        error: (err) => {
          const status = err.status ?? 500;
          this.logger.error(`${method} ${url} ${status} ${Date.now() - start}ms`);
        },
      }),
    );
  }
}
```

**Rationale**: `tap()` observes without modifying. NestJS `Logger` integrates with the framework's logging system (prefixed, log-level aware) vs raw `console.log`. Error branch captures failures with correct status code and timing.

**Alternatives considered**: Winston/Pino structured logger — deferred; can be plugged in later by replacing `Logger`. Logging request body — rejected (security risk: passwords, tokens in logs).

---

## 5. Bootstrap Order in `main.ts`

**Decision**: Register in this order: `useGlobalPipes` → `useGlobalInterceptors` → `useGlobalFilters`. Within interceptors: `LoggingInterceptor` before `ResponseInterceptor`.

**Rationale**: NestJS request pipeline flows: Guards → Interceptors (pre) → Pipes → Handler → Interceptors (post) → Filters (on error). Registering `LoggingInterceptor` first in the array means it wraps the outermost Observable and captures total request time including `ResponseInterceptor` wrapping. Filters catch exceptions thrown anywhere in the chain.

**Alternatives considered**: Registering globally via `APP_INTERCEPTOR` providers — functionally identical, but adds boilerplate to `AppModule`. Chosen approach (`useGlobal*`) is simpler for a foundational module.

---

## 6. pnpm Workspace Internal Package References

**Decision**: Use `workspace:*` protocol for all internal package references.

```json
{
  "dependencies": {
    "@hrm/types": "workspace:*",
    "@hrm/dto":   "workspace:*",
    "@hrm/config": "workspace:*"
  }
}
```

**Rationale**: `workspace:*` guarantees local resolution regardless of `linkWorkspacePackages` setting. On publish, pnpm auto-converts to the exact installed version. Prevents accidental registry resolution if a package with the same name exists on npm.

**Alternatives considered**: Relying on `linkWorkspacePackages: true` default — rejected (implicit, fragile). `workspace:^` — rejected (unnecessary semver ranges when all packages are in the same repo and versioned together).
