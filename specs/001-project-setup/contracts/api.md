# API Contracts: M01 — Project Setup

**Module**: M01 (Project Setup)  
**Base URL**: `http://localhost:3001/api/v1` (dev)

---

## GET /health

Health check endpoint. Used by load balancer probes and uptime monitors.

**Auth**: None (`@Public()`)  
**Rate limiting**: None

### Request

No body. No query parameters. No headers required.

### Success Response — 200 OK

```json
{
  "status": true,
  "message": "OK",
  "data": {
    "uptime": 12345.67,
    "timestamp": "2026-04-09T10:00:00.000Z"
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `status` | `boolean` | Always `true` on success |
| `message` | `string` | Always `"OK"` |
| `data.uptime` | `number` | `process.uptime()` — seconds since app start |
| `data.timestamp` | `string` | ISO 8601 UTC timestamp at time of request |

### Error Response — 500 Internal Server Error

Returned if a critical infrastructure failure occurs (e.g., Prisma cannot reach the DB).

```json
{
  "status": false,
  "message": "Internal server error"
}
```

### Notes

- Response time should be < 100ms — endpoint does no DB queries
- Wrapped by `ResponseInterceptor` like all other endpoints
- Logged by `LoggingInterceptor` (method, path, status, duration)
