export interface JwtPayload {
  sub: string;
  type: 'admin' | 'employee';
  jti: string;
  iat: number;
  exp: number;
}
