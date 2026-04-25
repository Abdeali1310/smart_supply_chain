import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import BatchCreationForm from "../components/BatchCreationForm";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8001";

interface Batch {
  id: string;
  batch_id: string;
  forest_type: string;
  quantity: number;
  harvest_date: string;
  current_stage: number;
  stage_name: string;
  harvest_location: string;
  harvester_address: string;
  current_handler: string;
}

interface TransferForm {
  batchId: string;
  newHandler: string;
  destination: string;
  certifications: string;
  remarks: string;
}

export default function Dashboard() {
  const { user, role, walletAddress, isRoleLoading } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [transferData, setTransferData] = useState<TransferForm>({
    batchId: "",
    newHandler: "",
    destination: "",
    certifications: "",
    remarks: ""
  });
  const [loading, setLoading] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchBatches();
  }, []);

  const fetchBatches = async () => {
    try {
      const response = await fetch(`${API_BASE}/batches`);
      const data = await response.json();
      setBatches(data.data || []);
    } catch (err) {
      console.error("Error fetching batches:", err);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setTxHash(null);

    if (!user?.uid || !walletAddress) {
      setError("Please login and connect wallet first");
      setLoading(false);
      return;
    }

    try {
      // Use the appropriate endpoint based on current stage
      // For demo, we default to transfer to trader
      const endpoint = `${API_BASE}/transfer/trader`;
      
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firebase_uid: user.uid,
          batch_id: transferData.batchId,
          to_address: transferData.newHandler,
          quantity: 1, // Default quantity
          private_key: "", // Would need to be passed or retrieved from secure storage
          destination: transferData.destination,
          certifications: transferData.certifications,
          remarks: transferData.remarks
        })
      });

      const result = await response.json();
      
      if (response.ok && result.txHash) {
        setTxHash(result.txHash);
        fetchBatches();
        setShowTransferForm(false);
        setTransferData({
          batchId: "",
          newHandler: "",
          destination: "",
          certifications: "",
          remarks: ""
        });
      } else {
        setError(result.detail?.reason || result.error || "Transfer failed - do you have the required role?");
      }
    } catch (err) {
      setError("Failed to submit transfer");
    } finally {
      setLoading(false);
    }
  };

  const stageNames = [
    "Created",
    "Harvested", 
    "At Depot",
    "With Trader",
    "Processed",
    "With Wholesaler",
    "Exported"
  ];

  return (
    <div className="container mx-auto p-6">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-gray-800">Welcome, {user?.displayName}</h2>
        <p className="text-gray-600">Manage your forest supply chain operations</p>
      </div>

      {/* Role and Wallet Status Card */}
      <div className="mb-6 bg-gradient-to-r from-green-600 to-emerald-600 rounded-lg shadow-lg p-6 text-white">
        <div className="flex flex-wrap gap-6">
          <div>
            <p className="text-sm text-green-100">Your Role</p>
            <p className="text-xl font-bold">{role || (isRoleLoading ? "Loading..." : "Not Assigned")}</p>
          </div>
          <div>
            <p className="text-sm text-green-100">Firebase UID (for admin)</p>
            <p className="text-xs font-mono">{user?.uid}</p>
          </div>
          <div>
            <p className="text-sm text-green-100">Wallet Address</p>
            <p className="text-sm font-mono">
              {walletAddress ? `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}` : "Not Connected"}
            </p>
          </div>
          {role === "NONE" && (
            <div className="ml-auto">
              <p className="text-sm text-yellow-200">Link your wallet and get assigned a role to start</p>
            </div>
          )}
        </div>
      </div>

      {txHash && (
        <div className="mb-6 p-4 bg-green-100 border border-green-400 rounded-lg">
          <p className="font-medium text-green-800">Transfer Successful!</p>
          <p className="text-sm text-green-600">Tx Hash: {txHash}</p>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-red-100 border border-red-400 rounded-lg">
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {/* Role-based Action Buttons */}
      <div className="mb-6 flex flex-wrap gap-4">
        {/* HARVESTER can create new batches */}
        {walletAddress && role === "HARVESTER" && (
          <button
            onClick={() => setShowTransferForm(!showTransferForm)}
            className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            {showTransferForm ? "Hide Form" : "Create New Batch"}
          </button>
        )}

        {/* DEPOT and above can transfer batches */}
        {walletAddress && role && role !== "NONE" && role !== "HARVESTER" && (
          <button
            onClick={() => setShowTransferForm(!showTransferForm)}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            {showTransferForm ? "Hide Form" : "Transfer Batch"}
          </button>
        )}

        {/* Admin can see all users */}
        {role === "ADMIN" && (
          <button
            className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
            onClick={() => window.location.href = "/admin"}
          >
            Admin Panel
          </button>
        )}

        {/* Show warning if no wallet */}
        {!walletAddress && (
          <div className="px-6 py-3 bg-yellow-100 text-yellow-800 rounded-lg">
            Connect your MetaMask wallet to perform actions
          </div>
        )}

        {/* Show warning if role not assigned */}
        {walletAddress && !role && !isRoleLoading && (
          <div className="px-6 py-3 bg-yellow-100 text-yellow-800 rounded-lg">
            Contact admin to assign your blockchain role
          </div>
        )}
      </div>

      {/* Show Batch Creation Form for HARVESTERS */}
      {showTransferForm && role === "HARVESTER" && (
        <div className="mb-8">
          <BatchCreationForm
            onSuccess={() => {
              setTxHash(null);
              setShowTransferForm(false);
              fetchBatches();
            }}
            onCancel={() => setShowTransferForm(false)}
          />
        </div>
      )}

      {/* Show Transfer Form for other roles */}
      {showTransferForm && role !== "HARVESTER" && (
        <div className="mb-8 bg-white p-6 rounded-lg shadow-md">
          <h3 className="text-xl font-semibold mb-4">New Batch Transfer</h3>
          <form onSubmit={handleTransfer} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Batch ID
                </label>
                <select
                  value={transferData.batchId}
                  onChange={(e) => setTransferData({...transferData, batchId: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  required
                >
                  <option value="">Select Batch</option>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.batch_id}>
                      {batch.batch_id} - {batch.forest_type}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  New Handler Address
                </label>
                <input
                  type="text"
                  value={transferData.newHandler}
                  onChange={(e) => setTransferData({...transferData, newHandler: e.target.value})}
                  placeholder="0x..."
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Destination
                </label>
                <input
                  type="text"
                  value={transferData.destination}
                  onChange={(e) => setTransferData({...transferData, destination: e.target.value})}
                  placeholder="Destination location"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Certifications
                </label>
                <input
                  type="text"
                  value={transferData.certifications}
                  onChange={(e) => setTransferData({...transferData, certifications: e.target.value})}
                  placeholder="FSC, PEFC, etc."
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Remarks
              </label>
              <textarea
                value={transferData.remarks}
                onChange={(e) => setTransferData({...transferData, remarks: e.target.value})}
                placeholder="Additional notes..."
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                rows={3}
              />
            </div>
            <button
              type="submit"
              disabled={loading || !walletAddress || !role || role === "NONE"}
              className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? "Processing..." : "Submit Transfer"}
            </button>
          </form>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="p-4 border-b border-gray-200">
          <h3 className="text-xl font-semibold text-gray-800">Active Batches</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Batch ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Quantity</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Stage</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {batches.map((batch) => (
                <tr key={batch.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {batch.batch_id}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {batch.forest_type}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {batch.quantity}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">
                      {stageNames[batch.current_stage] || `Stage ${batch.current_stage}`}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {batch.harvest_location}
                  </td>
                </tr>
              ))}
              {batches.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                    No batches found. Create your first batch to get started.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}