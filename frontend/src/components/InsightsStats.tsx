import type { Insights } from "../types/batch";

interface Props {
    insights: Insights;
}

export default function InsightStats({ insights }: Props) {
    const retained = 100 - insights.lossPercent;
    const isHighLoss = insights.lossPercent > 10;

    return (
        <div className="animate-fade-up-delay-2">
            {/* Three stat cards */}
            <div className="grid grid-cols-3 gap-3 mb-3">
                <div className="bg-white rounded-xl px-5 py-4 border border-stone-dark">
                    <div className="font-mono text-[10px] text-ink-light uppercase tracking-widest mb-1.5">
                        Initial Qty
                    </div>
                    <div className="font-display text-2xl font-semibold text-leaf tracking-tight">
                        {insights.initialQuantity}
                    </div>
                    <div className="font-mono text-[10px] text-ink-light mt-1">units harvested</div>
                </div>

                <div className="bg-white rounded-xl px-5 py-4 border border-stone-dark">
                    <div className="font-mono text-[10px] text-ink-light uppercase tracking-widest mb-1.5">
                        Final Qty
                    </div>
                    <div className="font-display text-2xl font-semibold text-ink tracking-tight">
                        {insights.finalQuantity}
                    </div>
                    <div className="font-mono text-[10px] text-ink-light mt-1">units received</div>
                </div>

                <div className="bg-white rounded-xl px-5 py-4 border border-stone-dark">
                    <div className="font-mono text-[10px] text-ink-light uppercase tracking-widest mb-1.5">
                        Total Loss
                    </div>
                    <div
                        className={`font-display text-2xl font-semibold tracking-tight ${isHighLoss ? "text-red-500" : "text-amber-600"
                            }`}
                    >
                        {insights.lossPercent}%
                    </div>
                    <div className="font-mono text-[10px] text-ink-light mt-1">
                        {insights.loss} units lost
                    </div>
                </div>
            </div>

            {/* Retention bar */}
            <div className="bg-white rounded-xl px-5 py-4 border border-stone-dark">
                <div className="font-mono text-[10px] text-ink-light uppercase tracking-widest mb-3">
                    Quantity Retained Through Chain
                </div>
                <div className="h-2 bg-stone-dark rounded-full overflow-hidden mb-2">
                    <div
                        className={`h-full rounded-full transition-all duration-1000 ${isHighLoss ? "bg-red-400" : "bg-leaf"
                            }`}
                        style={{ width: `${retained}%` }}
                    />
                </div>
                <div className="flex justify-between font-mono text-[10px] text-ink-light">
                    <span>0</span>
                    <span className={isHighLoss ? "text-red-500" : "text-leaf"}>
                        {insights.finalQuantity} of {insights.initialQuantity} units retained
                    </span>
                    <span>{insights.initialQuantity}</span>
                </div>
            </div>
        </div>
    );
}