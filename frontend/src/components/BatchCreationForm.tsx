import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

interface BatchCreationFormProps {
  onSuccess?: (batchId: string) => void;
  onCancel?: () => void;
}

interface BatchFormData {
  batchId: string;
  product: string;
  quantity: number;
  permitId: string;
  gpsLocation: string;
  depotAddress: string;
}

interface Depot {
  firebaseUid: string;
  username: string;
  walletAddress: string;
  createdAt: string;
}

const productTypes = [
  { value: "bamboo", label: "Bamboo" },
  { value: "timber", label: "Timber" },
  { value: "tendu", label: "Tendu Leaves" },
  { value: "herbs", label: "Medicinal Herbs" },
  { value: "other", label: "Other" },
];

export default function BatchCreationForm({ onSuccess, onCancel }: BatchCreationFormProps) {
  const { user, walletAddress } = useAuth();
  const [formData, setFormData] = useState<BatchFormData>({
    batchId: "",
    product: "bamboo",
    quantity: 0,
    permitId: "",
    gpsLocation: "",
    depotAddress: "",
  });
  const [depots, setDepots] = useState<Depot[]>([]);
  const [depotsLoading, setDepotsLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [showPrivateKeyModal, setShowPrivateKeyModal] = useState(false);
  const [privateKey, setPrivateKey] = useState("");

  // Fetch registered depots when component mounts
  useEffect(() => {
    fetchDepots();
  }, []);

  const fetchDepots = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/depots`);
      if (response.ok) {
        const data = await response.json();
        setDepots(data.depots || []);
      } else {
        console.error("Failed to fetch depots");
      }
    } catch (err) {
      console.error("Error fetching depots:", err);
    } finally {
      setDepotsLoading(false);
    }
  };

  const generateBatchId = () => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    const batchId = `B${timestamp}${random}`;
    setFormData({ ...formData, batchId });
  };

  const getCurrentLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setFormData({ ...formData, gpsLocation: `${latitude},${longitude}` });
        },
        (err) => {
          console.error("Error getting location:", err);
          setError("Could not get GPS location. Please enter manually.");
        }
      );
    } else {
      setError("Geolocation is not supported by this browser.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!user?.uid || !walletAddress) {
      setError("Please login and connect wallet first");
      return;
    }

    if (!formData.batchId || !formData.product || formData.quantity <= 0 || !formData.permitId || !formData.depotAddress) {
      setError("Please fill in all required fields");
      return;
    }

    // Show private key modal for signing
    setShowPrivateKeyModal(true);
  };

  const handleCreateWithKey = async () => {
    if (!privateKey) {
      setError("Private key is required to sign the transaction");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/batch/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firebase_uid: user?.uid,
          batch_id: formData.batchId,
          product: formData.product,
          quantity: formData.quantity,
          permit_id: formData.permitId,
          gps_location: formData.gpsLocation,
          depot_address: formData.depotAddress,
          private_key: privateKey,
        }),
      });

      const result = await response.json();

      if (response.ok && result.txHash) {
        setTxHash(result.txHash);
        setShowPrivateKeyModal(false);
        setPrivateKey("");
        // Reset form
        setFormData({
          batchId: "",
          product: "bamboo",
          quantity: 0,
          permitId: "",
          gpsLocation: "",
          depotAddress: "",
        });
        onSuccess?.(result.batchId);
      } else {
        setError(result.detail?.reason || result.error || "Failed to create batch");
      }
    } catch (err) {
      setError("Failed to create batch. Please check your inputs and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-md">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-xl font-semibold text-gray-800">Create New Batch</h3>
        {onCancel && (
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-gray-600"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {txHash && (
        <div className="mb-4 p-4 bg-green-100 border border-green-400 rounded-lg">
          <p className="font-medium text-green-800">Batch Created Successfully!</p>
          <p className="text-sm text-green-600">Tx Hash: {txHash}</p>
          <p className="text-sm text-green-600">Batch ID: {formData.batchId}</p>
        </div>
      )}

      {error && (
        <div className="mb-4 p-4 bg-red-100 border border-red-400 rounded-lg">
          <p className="text-red-800">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Batch ID */}
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Batch ID <span className="text-red-500">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={formData.batchId}
                onChange={(e) => setFormData({ ...formData, batchId: e.target.value.toUpperCase() })}
                placeholder="e.g., B20250425ABC123"
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                required
              />
              <button
                type="button"
                onClick={generateBatchId}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
              >
                Generate
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-1">Unique identifier for this batch</p>
          </div>

          {/* Product Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Product Type <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.product}
              onChange={(e) => setFormData({ ...formData, product: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
              required
            >
              {productTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          {/* Quantity */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Quantity (kg) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min="1"
              value={formData.quantity || ""}
              onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })}
              placeholder="100"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
              required
            />
          </div>

          {/* Permit ID */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Permit ID <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={formData.permitId}
              onChange={(e) => setFormData({ ...formData, permitId: e.target.value })}
              placeholder="e.g., PERMIT-2025-001"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
              required
            />
            <p className="text-xs text-gray-500 mt-1">Forest Department permit number</p>
          </div>

          {/* GPS Location */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Harvest Location (GPS)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={formData.gpsLocation}
                onChange={(e) => setFormData({ ...formData, gpsLocation: e.target.value })}
                placeholder="e.g., 23.2156,72.6859"
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
              />
              <button
                type="button"
                onClick={getCurrentLocation}
                className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
            </div>
          </div>

          {/* Destination Depot - DROPDOWN */}
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Destination Depot <span className="text-red-500">*</span>
            </label>
            {depotsLoading ? (
              <div className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-gray-50">
                <span className="text-gray-500">Loading depots...</span>
              </div>
            ) : depots.length === 0 ? (
              <div className="w-full px-4 py-2 border border-yellow-300 rounded-lg bg-yellow-50">
                <span className="text-yellow-700">No depots registered yet. Please contact an admin.</span>
              </div>
            ) : (
              <select
                value={formData.depotAddress}
                onChange={(e) => setFormData({ ...formData, depotAddress: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
                required
              >
                <option value="">Select a depot...</option>
                {depots.map((depot) => (
                  <option key={depot.walletAddress} value={depot.walletAddress}>
                    {depot.username} — {depot.walletAddress.slice(0, 6)}...{depot.walletAddress.slice(-4)}
                  </option>
                ))}
              </select>
            )}
            <p className="text-xs text-gray-500 mt-1">
              Select the depot where this batch will be sent
            </p>
          </div>
        </div>

        <div className="flex gap-4 pt-4">
          <button
            type="submit"
            disabled={loading || !walletAddress || depots.length === 0}
            className="flex-1 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
          >
            {loading ? "Processing..." : "Create Batch"}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      {/* Private Key Modal */}
      {showPrivateKeyModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-xl max-w-md w-full mx-4">
            <h4 className="text-lg font-semibold mb-4">Sign Transaction</h4>
            <p className="text-sm text-gray-600 mb-4">
              Enter your private key to sign the batch creation transaction. 
              This key is used only for signing and is not stored.
            </p>
            <input
              type="password"
              value={privateKey}
              onChange={(e) => setPrivateKey(e.target.value)}
              placeholder="0x..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg mb-4 font-mono text-sm"
            />
            <div className="flex gap-4">
              <button
                onClick={handleCreateWithKey}
                disabled={loading || !privateKey}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {loading ? "Signing..." : "Sign & Create"}
              </button>
              <button
                onClick={() => {
                  setShowPrivateKeyModal(false);
                  setPrivateKey("");
                }}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
