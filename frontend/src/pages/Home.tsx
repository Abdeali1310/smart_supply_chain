import { useState } from "react";
import { useNavigate } from "react-router-dom";
import TopBar from "../components/TopBar";

export default function Home() {
    const navigate = useNavigate();
    const [batchId, setBatchId] = useState("");
    const [isSearching, setIsSearching] = useState(false);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        if (batchId.trim()) {
            setIsSearching(true);
            navigate(`/batch/${batchId.trim()}`);
        }
    };

    const handleDemo = (demoId: string) => {
        setIsSearching(true);
        navigate(`/batch/${demoId}`);
    };

    return (
        <div className="max-w-2xl min-h-screen mx-auto px-5 py-10 space-y-8">
            <TopBar />

            {/* Hero Section */}
            <div className="text-center space-y-4">
                <h1 className="font-display text-4xl md:text-5xl text-forest">
                    ForestChain
                </h1>
                <p className="text-lg text-ink-mid max-w-md mx-auto">
                    AI-Driven Smart Forest Supply Chain & Traceability System
                </p>
                {/* <p className="text-sm text-ink-light">
                    Google Solution Challenge 2026 | Gujarat Forest Department
                </p> */}
            </div>

            {/* Search Box */}
            <form onSubmit={handleSearch} className="relative">
                <div className="flex items-center bg-white rounded-2xl border border-stone-300 shadow-lg overflow-hidden">
                    <span className="pl-5 text-2xl">🔍</span>
                    <input
                        type="text"
                        value={batchId}
                        onChange={(e) => setBatchId(e.target.value.toUpperCase())}
                        placeholder="Enter Batch ID (e.g., B100)"
                        className="flex-1 px-4 py-5 font-mono text-lg outline-none placeholder:text-ink-light"
                    />
                    <button
                        type="submit"
                        disabled={isSearching || !batchId.trim()}
                        className="px-6 py-5 bg-forest text-white font-medium hover:bg-forest-mid transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isSearching ? "Searching..." : "Track"}
                    </button>
                </div>
            </form>

            {/* Demo Batches */}
            <div className="bg-stone-50 rounded-2xl p-6 border border-stone-200">
                <h3 className="font-display text-lg text-forest mb-4">Try Demo Batches</h3>
                <div className="grid grid-cols-2 gap-3">
                    <button
                        onClick={() => handleDemo("B100")}
                        className="p-4 bg-white rounded-xl border border-stone-200 hover:border-leaf hover:shadow-md transition-all text-left"
                    >
                        <div className="font-mono text-forest font-medium">B100</div>
                        <div className="text-sm text-ink-mid">Bamboo • 100 units</div>
                        <div className="text-xs text-ink-light mt-1">Simple transfer</div>
                    </button>
                    <button
                        onClick={() => handleDemo("B101")}
                        className="p-4 bg-white rounded-xl border border-stone-200 hover:border-leaf hover:shadow-md transition-all text-left"
                    >
                        <div className="font-mono text-forest font-medium">B101</div>
                        <div className="text-sm text-ink-mid">Bamboo • 90 units</div>
                        <div className="text-xs text-bark mt-1">With anomaly detected</div>
                    </button>
                </div>
            </div>

            {/* Three Pillars */}
            {/* <div className="grid grid-cols-3 gap-4">
                <div className="text-center p-4">
                    <div className="text-3xl mb-2">🧠</div>
                    <div className="font-medium text-forest">Memory</div>
                    <div className="text-xs text-ink-light">Blockchain tamper-proof</div>
                </div>
                <div className="text-center p-4">
                    <div className="text-3xl mb-2">👁️</div>
                    <div className="font-medium text-forest">Eyes</div>
                    <div className="text-xs text-ink-light">Real-time visibility</div>
                </div>
                <div className="text-center p-4">
                    <div className="text-3xl mb-2">⚡</div>
                    <div className="font-medium text-forest">Brain</div>
                    <div className="text-xs text-ink-light">AI forecasting</div>
                </div>
            </div> */}

            {/* UNSDGs */}
            <div className="text-center pt-4 border-t border-stone-200">
                <p className="text-xs text-ink-light mb-2">Aligned with UN SDGs</p>
                <div className="flex justify-center gap-3 text-sm">
                    <span className="px-3 py-1 bg-leaf/10 text-leaf rounded-full">SDG 12</span>
                    <span className="px-3 py-1 bg-leaf/10 text-leaf rounded-full">SDG 15</span>
                    <span className="px-3 py-1 bg-leaf/10 text-leaf rounded-full">SDG 10</span>
                </div>
            </div>
        </div>
    );
}