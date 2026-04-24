const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export interface WalletLinkStatus {
  linked: boolean;
  walletAddress?: string;
  role?: string;
  createdAt?: string;
}

export interface UserRole {
  role: string;
  walletAddress: string | null;
}

export interface PermissionCheck {
  hasPermission: boolean;
  userLevel?: number;
  requiredLevel?: number;
  reason?: string;
}

export interface User {
  firebaseUid: string;
  walletAddress: string;
  role: string;
  createdAt: string;
  updatedAt: string;
}

export interface Role {
  name: string;
  level: number;
}

class WalletService {
  private adminApiKey: string | null = null;

  setAdminApiKey(key: string) {
    this.adminApiKey = key;
  }

  async getLinkStatus(firebaseUid: string): Promise<WalletLinkStatus> {
    const response = await fetch(`${API_BASE}/api/wallet/link-status/${firebaseUid}`);
    if (!response.ok) {
      throw new Error('Failed to get wallet link status');
    }
    return response.json();
  }

  async linkWallet(firebaseUid: string, walletAddress: string): Promise<{ success: boolean; walletAddress: string; message: string }> {
    const response = await fetch(`${API_BASE}/api/wallet/link`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        firebaseUid,
        walletAddress,
        signature: '', // In production, sign a message to prove ownership
      }),
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Failed to link wallet');
    }
    return response.json();
  }

  async getUserRole(firebaseUid: string): Promise<UserRole> {
    const response = await fetch(`${API_BASE}/api/user/role/${firebaseUid}`);
    if (!response.ok) {
      throw new Error('Failed to get user role');
    }
    return response.json();
  }

  async checkPermission(firebaseUid: string, requiredRole: string): Promise<PermissionCheck> {
    const response = await fetch(`${API_BASE}/api/check-permission/${firebaseUid}?required_role=${requiredRole}`);
    if (!response.ok) {
      throw new Error('Failed to check permission');
    }
    return response.json();
  }

  async getRoles(): Promise<Role[]> {
    const response = await fetch(`${API_BASE}/api/roles`);
    if (!response.ok) {
      throw new Error('Failed to get roles');
    }
    const data = await response.json();
    return data.roles;
  }

  async assignRole(firebaseUid: string, role: string): Promise<{ success: boolean; role: string }> {
    if (!this.adminApiKey) {
      throw new Error('Admin API key not set');
    }

    const response = await fetch(`${API_BASE}/api/users/assign-role`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-api-key': this.adminApiKey,
      },
      body: JSON.stringify({
        firebaseUid,
        role,
        adminApiKey: this.adminApiKey,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Failed to assign role');
    }
    return response.json();
  }

  async getUsers(): Promise<User[]> {
    if (!this.adminApiKey) {
      throw new Error('Admin API key not set');
    }

    const response = await fetch(`${API_BASE}/api/users`, {
      headers: {
        'x-admin-api-key': this.adminApiKey,
      },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Failed to get users');
    }
    const data = await response.json();
    return data.users;
  }

  async signMessage(message: string, walletAddress: string): Promise<string> {
    if (typeof window.ethereum === 'undefined') {
      throw new Error('MetaMask is not installed');
    }

    const signature = await window.ethereum.request({
      method: 'personal_sign',
      params: [message, walletAddress],
    });

    return signature as string;
  }
}

export const walletService = new WalletService();