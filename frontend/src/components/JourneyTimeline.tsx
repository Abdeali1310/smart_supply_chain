import type { HistoryItem } from "../types/batch";

interface JourneyTimelineProps {
    history: HistoryItem[];
}

const stageLabels: Record<string, string> = {
    "HARVESTER": "Harvester",
    "DEPOT": "Local Depot",
    "DEPOT[ANOMALY]": "Local Depot",
    "TRADER": "Trader",
    "TRADER[ANOMALY]": "Trader",
    "PROCESSOR": "Processor/Factory",
};

const stageIcons: Record<string, string> = {
    "HARVESTER": "🌲",
    "DEPOT": "🏠",
    "DEPOT[ANOMALY]": "⚠️🏠",
    "TRADER": "📦",
    "TRADER[ANOMALY]": "⚠️📦",
    "PROCESSOR": "🏭",
};

export default function JourneyTimeline({ history }: JourneyTimelineProps) {
    if (!history || history.length === 0) {
        return (
            <div className="bg-stone-50 rounded-2xl p-6 border border-stone-200">
                <h3 className="font-display text-lg text-forest mb-4">Journey Timeline</h3>
                <p className="text-ink-light">No history records found for this batch.</p>
            </div>
        );
    }

    return (
        <div className="bg-stone-50 rounded-2xl p-6 border border-stone-200">
            <h3 className="font-display text-lg text-forest mb-6">Journey Timeline</h3>
            
            <div className="relative">
                {/* Vertical line */}
                <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-stone-300" />
                
                <div className="space-y-6">
                    {history.map((item, index) => {
                        const isAnomaly = item.to.includes("ANOMALY");
                        const fromKey = item.from.replace("[ANOMALY]", "");
                        const toKey = item.to.replace("[ANOMALY]", "");
                        const fromLabel = stageLabels[fromKey] || item.from;
                        const toLabel = stageLabels[toKey] || item.to;
                        const icon = stageIcons[item.from] || "📍";
                        
                        return (
                            <div key={index} className="relative flex items-start gap-4 pl-8">
                                {/* Dot on timeline */}
                                <div className={`absolute left-2 w-5 h-5 rounded-full border-2 border-white ${
                                    isAnomaly 
                                        ? "bg-bark ring-2 ring-bark/30" 
                                        : "bg-leaf"
                                }`} />
                                
                                <div className={`flex-1 rounded-xl p-4 ${
                                    isAnomaly 
                                        ? "bg-bark/10 border border-bark/30" 
                                        : "bg-white border border-stone-200"
                                }`}>
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-2xl">{icon}</span>
                                        <span className="text-sm text-ink-light font-mono">
                                            {new Date(item.timestamp * 1000).toLocaleDateString("en-IN", {
                                                day: "numeric",
                                                month: "short",
                                                year: "numeric",
                                            })}
                                        </span>
                                    </div>
                                    
                                    <div className="flex items-center gap-2 text-sm">
                                        <span className="font-medium text-forest">{fromLabel}</span>
                                        <span className="text-ink-light">→</span>
                                        <span className="font-medium text-forest">{toLabel}</span>
                                        {isAnomaly && (
                                            <span className="bg-bark/20 text-bark text-xs px-2 py-0.5 rounded-full font-medium">
                                                Anomaly Detected
                                            </span>
                                        )}
                                    </div>
                                    
                                    <div className="mt-2 flex items-center gap-4 text-sm">
                                        <span className="text-ink-mid">
                                            <span className="font-medium text-ink">{item.quantity}</span> units transferred
                                        </span>
                                        <span className="text-ink-light text-xs">
                                            Actor: {item.actor.substring(0, 6)}...{item.actor.substring(38)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}