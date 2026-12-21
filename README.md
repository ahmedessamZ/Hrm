# HRM Platform

A full HR management platform built as a **TypeScript monorepo**: a **NestJS** API and a **Next.js** web app sharing typed DTOs.

## Stack
- **API:** NestJS · Prisma (PostgreSQL) · JWT auth (Passport) · RBAC · Zod validation · event emitter · scheduled jobs · rate limiting (Throttler) · Helmet · i18n
- **Web:** Next.js · React Query · React Hook Form + Zod · Zustand · Tailwind / shadcn · next-intl
- **Monorepo:** pnpm workspaces · Turborepo · shared packages `@hrm/dto` and `@hrm/types`
- **Integrations:** AWS S3 storage · Microsoft Graph / Azure AD · Jira · Firebase notifications · email (Nodemailer)

## Modules
Auth · RBAC & permissions · Employees · Departments & positions · Attendance & work plans · QR attendance · Leave requests & approvals · Holidays · Recruitment · Assets · Documents · Medical insurance · Notifications · Settings & branding · Analytics dashboards · Jira integration

## Engineering
- **75 test files** (unit + e2e) with Jest
- **27 Prisma migrations**, built module by module
- **Spec-driven development:** every feature starts from a written spec (`specs/001` … `specs/0xx`)
- Architecture, database and onboarding notes in `docs/`

## Structure
```
apps/
  api/        NestJS API (src/<module>, prisma/, test/)
  web/        Next.js app
packages/
  dto/        shared request/response DTOs
  types/      shared types
  config/     eslint, prettier, tsconfig
specs/        feature specs
docs/         architecture, database, onboarding
```

## Run locally
```bash
pnpm install
cp .env.example .env        # set DATABASE_URL, JWT secrets
pnpm db:migrate
pnpm db:seed
pnpm dev                    # API + web via Turborepo
pnpm test                   # all tests
```
