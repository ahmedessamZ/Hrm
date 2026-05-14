// Shape of req.user after JwtStrategy validates the token
export interface AuthUser {
  id: string;
  type: 'admin' | 'employee';
  jti: string;
}
