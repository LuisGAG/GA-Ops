export type VendorRole = 'vendor' | 'manager' | 'admin';

export interface VendorSession {
  vendorId: string;
  name: string;
  email: string;
  role: VendorRole;
  commissionRate: number;
  allowedTerritories: string[];
  tokenExpiresAt: string;
  deviceId: string;
}

export interface AuthState {
  status: 'anonymous' | 'authenticated' | 'expired';
  session: VendorSession | null;
  offlineGraceUntil?: string;
}