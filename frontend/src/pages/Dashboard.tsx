import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import BatchCreationForm from "../components/BatchCreationForm";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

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
  quantity: number;
  destination: string;
  certifications: string;
  remarks: string;
}

interface Recipient {
  firebaseUid: string;
  username: string;
  walletAddress: string;
  role: string;
}

export default function Dashboard() {
  const { user, role, walletAddress, isRoleLoading } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [transferableBatches, setTransferableBatches] = useState<Batch[]>([]);
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [transferData, setTransferData] = useState<TransferForm>({
    batchId: "",
    newHandler: "",
    quantity: 0,
    destination: "",
    certifications: "",
    remarks: ""
  });
  const [loading, setLoading] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);

  // Helper function - declared before useEffect to avoid TDZ
  const getTargetRole = (): string => {
    switch (role) {
      case "DEPOT": return "TRADER";
      case "TRADER": return "PROCESSOR";
      case "PROCESSOR": return "WHOLESALER";
      case "WHOLESALER": return "EXPORTER";
      default: return "TRADER";
    }
  };

  // Get selected batch from transferable list for validation
  const selectedBatch = transferableBatches.find(b => b.batch_id === transferData.batchId);

  const fetchBatches = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/batches/blockchain/${walletAddress}`);
      const data = await response.json();
      setBatches(data.data || []);
    } catch {
      // Fallback to database
      try {
        const response = await fetch(`${API_BASE}/api/batches`);
        const data = await response.json();
        setBatches(data.data || []);
      } catch (fallbackErr) {
        console.error("Fallback fetch also failed:", fallbackErr);
      }
    }
  };

  const fetchTransferableBatches = async () => {
    if (!user?.uid) return;
    try {
      const response = await fetch(`${API_BASE}/api/batches/transferable/${user.uid}`);
      const data = await response.json();
      setTransferableBatches(data.data || []);
    } catch {
      setTransferableBatches([]);
    }
  };

  const fetchRecipients = async (targetRole: string) => {
    setRecipientsLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/users/by-role/${targetRole}`);
      const data = await response.json();
      setRecipients(data.users || []);
    } catch {
      setRecipients([]);
    } finally {
      setRecipientsLoading(false);
    }
  };

  // Fetch batches when wallet changes
  useEffect(() => {
    fetchBatches();
  }, [walletAddress]);

  // Fetch transferable batches + recipients when transfer form opens
  useEffect(() => {
    if (showTransferForm && role && role !== "HARVESTER" && role !== "NONE" && role !== "ADMIN") {
      fetchTransferableBatches();
      fetchRecipients(getTargetRole());
    }
  }, [showTransferForm, role]);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Prevent duplicate submissions
    if (isTransferring) return;
    
    setLoading(true);
    setIsTransferring(true);
    setError(null);
    setTxHash(null);

    if (!user?.uid || !walletAddress) {
      setError("Please login and connect wallet first");
      setLoading(false);
      setIsTransferring(false);
      return;
    }

    // Client-side quantity validation
    if (selectedBatch && transferData.quantity > selectedBatch.quantity) {
      setError(`Quantity cannot exceed batch quantity (${selectedBatch.quantity} kg)`);
      setLoading(false);
      setIsTransferring(false);
      return;
    }

    try {
      const endpoint = `${API_BASE}/transfer/${getTargetRole().toLowerCase()}`;

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firebase_uid: user.uid,
          batch_id: transferData.batchId,
          to_address: transferData.newHandler,
          quantity: transferData.quantity,
          private_key: "",
          destination: transferData.destination,
          certifications: transferData.certifications,
          remarks: transferData.remarks
        })
      });

      const result = await response.json();

      if (response.ok && result.txHash) {
        setTxHash(result.txHash);
        fetchBatches();
        fetchTransferableBatches();
        setShowTransferForm(false);
        setTransferData({
          batchId: "",
          newHandler: "",
          quantity: 0,
          destination: "",
          certifications: "",
          remarks: ""
        });
      } else {
        // Show detailed error from backend validation
        const errorMsg = typeof result.detail === 'string' 
          ? result.detail 
          : result.detail?.reason || result.detail?.error || result.error || "Transfer failed";
        setError(errorMsg);
      }
    } catch (err) {
      setError("Failed to submit transfer");
    } finally {
      setLoading(false);
      setIsTransferring(false);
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

  // Stage color for badges
  const getStageColor = (stage: number) => {
    const colors: Record<number, string> = {
      0: "bg-gray-100 text-gray-800",
      1: "bg-green-100 text-green-800",
      2: "bg-blue-100 text-blue-800",
      3: "bg-yellow-100 text-yellow-800",
      4: "bg-purple-100 text-purple-800",
      5: "bg-indigo-100 text-indigo-800",
    };
    return colors[stage] || "bg-gray-100 text-gray-800";
  };

  // Quantity warning threshold (>5% loss)
  const quantityWarning = selectedBatch && transferData.quantity > 0
    ? transferData.quantity < (selectedBatch.quantity * 95 / 100)
    : false;

  return (
    <div className="container mx-auto p-6">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-gray-800">Welcome, {user?.displayName}</h2>
        <p className="text-gray-600">Manage your forest supply chain operations</p>
      </div>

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

      <div className="mb-6 flex flex-wrap gap-4">
        {walletAddress && role === "HARVESTER" && (
          <button
            onClick={() => setShowTransferForm(!showTransferForm)}
            className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            {showTransferForm ? "Hide Form" : "Create New Batch"}
          </button>
        )}

        {walletAddress && role && role !== "NONE" && role !== "HARVESTER" && role !== "ADMIN" && role !== "EXPORTER" && (
          <button
            onClick={() => setShowTransferForm(!showTransferForm)}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            {showTransferForm ? "Hide Form" : `Transfer Batch → ${getTargetRole()}`}
          </button>
        )}

        {role === "ADMIN" && (
          <button
            className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
            onClick={() => window.location.href = "/admin"}
          >
            Admin Panel
          </button>
        )}

        {!walletAddress && (
          <div className="px-6 py-3 bg-yellow-100 text-yellow-800 rounded-lg">
            Connect your MetaMask wallet to perform actions
          </div>
        )}

        {walletAddress && !role && !isRoleLoading && (
          <div className="px-6 py-3 bg-yellow-100 text-yellow-800 rounded-lg">
            Contact admin to assign your blockchain role
          </div>
        )}
      </div>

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

      {showTransferForm && role !== "HARVESTER" && role !== "ADMIN" && role !== "EXPORTER" && (
        <div className="mb-8 bg-white p-6 rounded-lg shadow-md">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-xl font-semibold">
              Transfer to {getTargetRole()}
              <span className="ml-2 text-sm font-normal text-gray-500">
                ({role} → {getTargetRole()})
              </span>
            </h3>
            <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">
              Only showing your batches at stage {role}
            </span>
          </div>
          
          <form onSubmit={handleTransfer} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Batch ID — filtered to transferable only */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Batch ID <span className="text-red-500">*</span>
                </label>
                <select
                  value={transferData.batchId}
                  onChange={(e) => {
                    const batchId = e.target.value;
                    const batch = transferableBatches.find(b => b.batch_id === batchId);
                    setTransferData({ 
                      ...transferData, 
                      batchId,
                      // Auto-populate quantity with batch's current quantity
                      quantity: batch ? batch.quantity : 0
                    });
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  required
                >
                  <option value="">Select Batch</option>
                  {transferableBatches.map((batch) => (
                    <option key={batch.id} value={batch.batch_id}>
                      {batch.batch_id} — {batch.forest_type} ({batch.quantity} kg)
                    </option>
                  ))}
                </select>
                {transferableBatches.length === 0 && (
                  <p className="mt-1 text-xs text-yellow-600">
                    No batches available for transfer. You need batches at the {role} stage that you own.
                  </p>
                )}
              </div>

              {/* Recipient dropdown */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Select {getTargetRole()} <span className="text-red-500">*</span>
                </label>
                <select
                  value={transferData.newHandler}
                  onChange={(e) => setTransferData({ ...transferData, newHandler: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  required
                  disabled={recipientsLoading}
                >
                  <option value="">
                    {recipientsLoading ? 'Loading...' : `Select ${getTargetRole()}`}
                  </option>
                  {recipients.map((recipient) => (
                    <option key={recipient.walletAddress} value={recipient.walletAddress}>
                      {recipient.username || 'Unknown'} ({recipient.walletAddress.slice(0, 6)}...{recipient.walletAddress.slice(-4)})
                    </option>
                  ))}
                </select>
                {!recipientsLoading && recipients.length === 0 && (
                  <p className="mt-1 text-xs text-yellow-600">
                    No {getTargetRole()} users found. Please contact admin.
                  </p>
                )}
              </div>

              {/* Quantity — with max validation */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Quantity Sending (kg) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={transferData.quantity || ""}
                  onChange={(e) => setTransferData({ ...transferData, quantity: Number(e.target.value) })}
                  placeholder="e.g. 95"
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 ${
                    selectedBatch && transferData.quantity > selectedBatch.quantity 
                      ? 'border-red-500 bg-red-50' 
                      : 'border-gray-300'
                  }`}
                  required
                  min={1}
                  max={selectedBatch?.quantity || undefined}
                />
                {selectedBatch && (
                  <div className="mt-1 space-y-0.5">
                    <p className="text-xs text-gray-500">
                      Max: {selectedBatch.quantity} kg
                    </p>
                    {transferData.quantity > selectedBatch.quantity && (
                      <p className="text-xs text-red-600 font-medium">
                        ⚠ Cannot exceed batch quantity ({selectedBatch.quantity} kg)
                      </p>
                    )}
                    {quantityWarning && (
                      <p className="text-xs text-amber-600">
                        ⚠ &gt;5% loss detected — anomaly will be flagged on blockchain
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Destination */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Destination
                </label>
                <input
                  type="text"
                  value={transferData.destination}
                  onChange={(e) => setTransferData({ ...transferData, destination: e.target.value })}
                  placeholder="Destination location"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                />
              </div>

              {/* Certifications */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Certifications
                </label>
                <input
                  type="text"
                  value={transferData.certifications}
                  onChange={(e) => setTransferData({ ...transferData, certifications: e.target.value })}
                  placeholder="FSC, PEFC, etc."
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                />
              </div>
            </div>

            {/* Remarks */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Remarks
              </label>
              <textarea
                value={transferData.remarks}
                onChange={(e) => setTransferData({ ...transferData, remarks: e.target.value })}
                placeholder="Additional notes..."
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                rows={3}
              />
            </div>

            <button
              type="submit"
              disabled={
                loading || 
                isTransferring || 
                !walletAddress || 
                !role || 
                role === "NONE" ||
                !transferData.batchId ||
                !transferData.newHandler ||
                transferData.quantity <= 0 ||
                (selectedBatch ? transferData.quantity > selectedBatch.quantity : false)
              }
              className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isTransferring ? "Transfer in progress..." : loading ? "Processing..." : "Submit Transfer"}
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
                    {batch.quantity} kg
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStageColor(batch.current_stage)}`}>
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
