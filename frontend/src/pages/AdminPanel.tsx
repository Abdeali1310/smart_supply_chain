import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";
const ADMIN_API_KEY = "forest_admin_secure_key_2026";

interface UserInfo {
  firebaseUid: string;
  username: string;        // ← ADDED
  walletAddress: string;
  role: string;
  createdAt: string;
  updatedAt: string;
}

interface Role {
  name: string;
  level: number;
}

export default function AdminPanel() {
  const { role: userRole } = useAuth();
  const [users, setUsers] = useState<UserInfo[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [newRole, setNewRole] = useState<string>("");
  const [updating, setUpdating] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetchUsers();
    fetchRoles();
  }, []);

  const fetchUsers = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/users`, {
        headers: { "X-Admin-API-Key": ADMIN_API_KEY }
      });
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      }
    } catch (err) {
      console.error("Error fetching users:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchRoles = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/roles`);
      if (response.ok) {
        const data = await response.json();
        setRoles(data.roles || []);
      }
    } catch (err) {
      console.error("Error fetching roles:", err);
    }
  };

  const handleAssignRole = async (firebaseUid: string) => {
    if (!newRole) {
      setMessage({ type: "error", text: "Please select a role" });
      return;
    }

    setUpdating(true);
    setMessage(null);

    try {
      const response = await fetch(`${API_BASE}/api/users/assign-role`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-API-Key": ADMIN_API_KEY
        },
        body: JSON.stringify({
          firebaseUid: firebaseUid,
          role: newRole,
          adminApiKey: ADMIN_API_KEY
        })
      });

      const result = await response.json();
      if (response.ok && result.success) {
        setMessage({ type: "success", text: "Role assigned successfully" });
        setSelectedUser(null);
        setNewRole("");
        fetchUsers();
      } else {
        const errMsg = typeof result.detail === "string" ? result.detail : JSON.stringify(result.detail);
        setMessage({ type: "error", text: errMsg });
      }
    } catch (err) {
      setMessage({ type: "error", text: "Failed to assign role" });
    } finally {
      setUpdating(false);
    }
  };

  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      ADMIN: "bg-red-100 text-red-800",
      HARVESTER: "bg-green-100 text-green-800",
      DEPOT: "bg-blue-100 text-blue-800",
      TRADER: "bg-purple-100 text-purple-800",
      PROCESSOR: "bg-orange-100 text-orange-800",
      WHOLESALER: "bg-indigo-100 text-indigo-800",
      EXPORTER: "bg-pink-100 text-pink-800",
      NONE: "bg-gray-100 text-gray-800"
    };
    return colors[role] || "bg-gray-100 text-gray-800";
  };

  if (userRole !== "ADMIN") {
    return (
      <div className="container mx-auto p-6">
        <div className="bg-red-100 border border-red-400 rounded-lg p-6 text-center">
          <h2 className="text-xl font-bold text-red-800 mb-2">Access Denied</h2>
          <p className="text-red-600">You need ADMIN role to access this panel.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-gray-800">Admin Panel</h2>
        <p className="text-gray-600">Manage user roles and permissions</p>
      </div>

      {message && (
        <div className={`mb-6 p-4 rounded-lg ${message.type === "success" ? "bg-green-100 border-green-400 text-green-800" : "bg-red-100 border-red-400 text-red-800"} border`}>
          {message.text}
        </div>
      )}

      <div className="bg-white rounded-lg shadow-md overflow-hidden mb-8">
        <div className="p-4 border-b border-gray-200 bg-gray-50">
          <h3 className="text-lg font-semibold text-gray-800">All Users ({users.length})</h3>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Username</th>           {/* ← ADDED */}
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Firebase UID</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Wallet Address</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Current Role</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {users.map((u) => (
                  <tr key={u.firebaseUid || Math.random()} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm text-gray-900 font-medium">                                          {/* ← ADDED */}
                      {u.username || "—"}                                                                              {/* ← ADDED */}
                    </td>                                                                                               {/* ← ADDED */}
                    <td className="px-6 py-4 text-sm text-gray-900 font-mono">
                      {u.firebaseUid ? `${u.firebaseUid.slice(0, 8)}...${u.firebaseUid.slice(-4)}` : "N/A"}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 font-mono">
                      {u.walletAddress ? `${u.walletAddress.slice(0, 6)}...${u.walletAddress.slice(-4)}` : "Not linked"}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getRoleBadgeColor(u.role)}`}>
                        {u.role || "NONE"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {selectedUser === u.firebaseUid ? (
                        <div className="flex items-center gap-2">
                          <select
                            value={newRole}
                            onChange={(e) => setNewRole(e.target.value)}
                            className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-green-500"
                          >
                            <option value="">Select Role</option>
                            {roles.filter(r => r.name !== "ADMIN").map((r) => (
                              <option key={r.name} value={r.name}>{r.name}</option>
                            ))}
                          </select>
                          <button
                            onClick={() => handleAssignRole(u.firebaseUid)}
                            disabled={updating}
                            className="px-3 py-1 text-sm bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                          >
                            {updating ? "..." : "Save"}
                          </button>
                          <button
                            onClick={() => { setSelectedUser(null); setNewRole(""); }}
                            className="px-3 py-1 text-sm bg-gray-300 text-gray-700 rounded hover:bg-gray-400"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => { setSelectedUser(u.firebaseUid); setNewRole(u.role || ""); }}
                          className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                        >
                          Change Role
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-gray-500">  {/* ← colSpan 4 → 5 */}
                      No users found. Users appear after linking their wallet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg shadow-md p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">Role Hierarchy</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {roles.sort((a, b) => a.level - b.level).map((r) => (
            <div key={r.name} className="p-4 bg-gray-50 rounded-lg">
              <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getRoleBadgeColor(r.name)}`}>
                {r.name}
              </span>
              <p className="text-sm text-gray-500 mt-2">Level: {r.level}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}