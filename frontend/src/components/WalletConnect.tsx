import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "../contexts/AuthContext";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

declare global {
  interface Window {
    ethereum?: {
      isMetaMask?: boolean;
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on: (event: string, callback: (...args: unknown[]) => void) => void;
      removeListener: (event: string, callback: (...args: unknown[]) => void) => void;
    };
  }
}

interface WalletState {
  address: string | null;
  isConnecting: boolean;
  error: string | null;
  chainId: number | null;
}

const STORAGE_KEY = "forest_wallet_address";

export default function WalletConnect() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<WalletState>({
    address: null,
    isConnecting: false,
    error: null,
    chainId: null,
  });
  const [isLinked, setIsLinked] = useState(false);
  const [isLoading, setIsLoading] = useState(true); // Track initial load
  const userRef = useRef(user?.uid);

  // Keep ref in sync for stable comparisons
  useEffect(() => {
    userRef.current = user?.uid;
  }, [user?.uid]);

  // ─── 1. REHYDRATE FROM LOCALSTORAGE IMMEDIATELY ON MOUNT ───
  // This runs BEFORE auth is ready, so wallet address persists across navigation
  useEffect(() => {
    const savedAddress = localStorage.getItem(STORAGE_KEY);
    if (savedAddress) {
      setWallet((prev) => ({ ...prev, address: savedAddress }));
    }
    setIsLoading(false);
  }, []); // Empty deps — run once on mount

  // ─── 2. VERIFY SAVED WALLET AGAINST METAMASK (when auth ready) ───
  const checkSavedWalletConnection = useCallback(async (savedAddress: string) => {
    if (!window.ethereum) return;
    try {
      const accounts = await window.ethereum.request({ method: "eth_accounts" });
      const accs = accounts as string[];
      if (accs.length > 0 && accs[0].toLowerCase() === savedAddress.toLowerCase()) {
        const chainId = await window.ethereum.request({ method: "eth_chainId" });
        setWallet((prev) => ({
          ...prev,
          address: accs[0], // Use live address from MetaMask
          chainId: parseInt(chainId as string, 16),
        }));
      } else {
        // Wallet changed or disconnected in MetaMask — clear storage
        localStorage.removeItem(STORAGE_KEY);
        setWallet((prev) => ({ ...prev, address: null, chainId: null }));
        setIsLinked(false);
      }
    } catch (err) {
      console.error("Error checking saved wallet:", err);
    }
  }, []);

  // Verify when user becomes available
  useEffect(() => {
    if (!user?.uid) return;
    const savedAddress = localStorage.getItem(STORAGE_KEY);
    if (savedAddress) {
      checkSavedWalletConnection(savedAddress);
    }
  }, [user?.uid, checkSavedWalletConnection]);

  // ─── 3. ONLY CLEAR ON ACTUAL LOGOUT (not navigation) ───
  // Use a ref to track previous user state to distinguish logout from navigation
  const prevUserRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const currentUid = user?.uid;
    const prevUid = prevUserRef.current;

    // Case: Had user before, now don't → actual logout
    if (prevUid && !currentUid) {
      localStorage.removeItem(STORAGE_KEY);
      setWallet({ address: null, isConnecting: false, error: null, chainId: null });
      setIsLinked(false);
    }

    prevUserRef.current = currentUid;
  }, [user?.uid]);

  // ─── 4. CHECK LINK STATUS ───
  const checkLinkStatus = useCallback(async () => {
    if (!user?.uid) {
      setIsLinked(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/api/wallet/link-status/${user.uid}`);
      const data = await response.json();

      if (!data.linked) {
        setIsLinked(false);
        return;
      }

      const currentAddress = wallet.address || localStorage.getItem(STORAGE_KEY);
      if (currentAddress) {
        const storedAddress = data.walletAddress?.toLowerCase();
        const connectedAddress = currentAddress.toLowerCase();
        setIsLinked(storedAddress === connectedAddress);
      } else {
        setIsLinked(false);
      }
    } catch (err) {
      console.error("Error checking link status:", err);
      setIsLinked(false);
    }
  }, [user?.uid, wallet.address]);

  useEffect(() => {
    if (!user?.uid) return;
    checkLinkStatus();
  }, [user?.uid, wallet.address, checkLinkStatus]);

  // ─── 5. METAMASK EVENT LISTENERS ───
  useEffect(() => {
    const ethereum = window.ethereum;
    if (!ethereum) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const accs = accounts as string[];
      if (accs.length > 0) {
        setWallet((prev) => ({ ...prev, address: accs[0] }));
        localStorage.setItem(STORAGE_KEY, accs[0]);
      } else {
        setWallet((prev) => ({ ...prev, address: null, chainId: null }));
        setIsLinked(false);
        localStorage.removeItem(STORAGE_KEY);
      }
    };

    const handleChainChanged = (chainId: unknown) => {
      setWallet((prev) => ({
        ...prev,
        chainId: parseInt(chainId as string, 16),
      }));
    };

    ethereum.on("accountsChanged", handleAccountsChanged);
    ethereum.on("chainChanged", handleChainChanged);

    return () => {
      ethereum.removeListener("accountsChanged", handleAccountsChanged);
      ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, []);

  // ─── CONNECT WALLET ───
  const connectWallet = async () => {
    if (!window.ethereum) {
      setWallet((prev) => ({ ...prev, error: "Please install MetaMask" }));
      return;
    }

    setWallet((prev) => ({ ...prev, isConnecting: true, error: null }));

    try {
      const accounts = await window.ethereum.request({
        method: "eth_requestAccounts",
      });
      const accs = accounts as string[];

      if (accs.length === 0) {
        setWallet((prev) => ({ ...prev, isConnecting: false, error: "No wallet" }));
        return;
      }

      const chainId = await window.ethereum.request({ method: "eth_chainId" });
      const connectedAddress = accs[0];

      // Check if wallet is linked to another user
      if (user?.uid) {
        const checkResp = await fetch(`${API_BASE}/api/wallet/check-address/${connectedAddress}`);
        const checkData = await checkResp.json();

        if (checkData.linked && checkData.firebaseUid !== user.uid) {
          setWallet({
            address: connectedAddress,
            isConnecting: false,
            error: "Already linked to another account. Switch wallet.",
            chainId: parseInt(chainId as string, 16),
          });
          return;
        }
      }

      // Save immediately to localStorage so it persists across navigation
      localStorage.setItem(STORAGE_KEY, connectedAddress);

      setWallet({
        address: connectedAddress,
        isConnecting: false,
        error: null,
        chainId: parseInt(chainId as string, 16),
      });
    } catch (err) {
      const error = err as { code?: number };
      setWallet((prev) => ({
        ...prev,
        isConnecting: false,
        error: error.code === 4001 ? "Rejected" : "Connection failed",
      }));
    }
  };

  // ─── LINK WALLET ───
  const linkWallet = async () => {
    if (!user || !wallet.address) return;

    try {
      const response = await fetch(`${API_BASE}/api/wallet/link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firebaseUid: user.uid,
          walletAddress: wallet.address,
          signature: "",
        }),
      });

      const data = await response.json();

      if (data.success) {
        setIsLinked(true);
        localStorage.setItem(STORAGE_KEY, wallet.address);
      } else if (response.status === 409) {
        setWallet((prev) => ({ ...prev, error: "Linked to another account. Switch wallet." }));
      } else {
        setWallet((prev) => ({ ...prev, error: data.detail || "Link failed" }));
      }
    } catch (err) {
      setWallet((prev) => ({ ...prev, error: "Link failed" }));
    }
  };

  // ─── DISCONNECT ───
  const disconnectWallet = () => {
    localStorage.removeItem(STORAGE_KEY);
    setWallet({ address: null, isConnecting: false, error: null, chainId: null });
    setIsLinked(false);
  };

  // ─── HELPERS ───
  const formatAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const getChainName = (chainId: number | null) => {
    const chains: Record<number, string> = {
      1: "Ethereum",
      11155111: "Sepolia",
      137: "Polygon",
      80001: "Mumbai",
    };
    return chainId ? chains[chainId] || `Chain ${chainId}` : null;
  };

  // ─── RENDER ───
  if (!user) return null;
  if (isLoading) return null; // Or a loading spinner

  if (!wallet.address) {
    return (
      <button
        onClick={connectWallet}
        disabled={wallet.isConnecting}
        className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 disabled:opacity-50"
      >
        {wallet.isConnecting ? "..." : "Connect Wallet"}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3">
      {wallet.chainId && (
        <span className="text-xs px-2 py-1 bg-gray-200 rounded">
          {getChainName(wallet.chainId)}
        </span>
      )}

      {isLinked ? (
        <>
          <div className="flex items-center gap-2 px-3 py-2 bg-green-100 rounded-lg">
            <span className="text-sm font-medium text-green-800">
              {formatAddress(wallet.address)}
            </span>
          </div>
          <button
            onClick={disconnectWallet}
            className="text-gray-500 hover:text-gray-700"
            title="Disconnect"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
          </button>
        </>
      ) : (
        <>
          <span className="text-sm text-gray-600">
            {formatAddress(wallet.address)}
          </span>
          <button
            onClick={linkWallet}
            className="px-3 py-1.5 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600"
          >
            Link Wallet
          </button>
        </>
      )}

      {wallet.error && <span className="text-sm text-red-600">{wallet.error}</span>}
    </div>
  );
}