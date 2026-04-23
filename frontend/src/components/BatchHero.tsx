import type { Batch } from "../types/batch";

const stageLabels: Record<number, string> = {
    0: "HARVESTED",
    1: "AT DEPOT",
    2: "WITH TRADER",
    3: "AT PROCESSOR",
};

interface Props {
    batch: Batch;
}

export default function BatchHero({ batch }: Props) {
    return (
        <div className="relative bg-forest rounded-2xl px-8 py-7 mb-4 overflow-hidden animate-fade-up-delay-1">
            {/* decorative circles */}
            <div className="absolute -right-8 -top-8 w-44 h-44 rounded-full bg-leaf-light opacity-5 pointer-events-none" />
            <div className="absolute right-8 -bottom-10 w-24 h-24 rounded-full bg-leaf-light opacity-[0.04] pointer-events-none" />

            <div className="font-mono text-leaf-light text-[10px] tracking-[3px] uppercase mb-1.5">
                Batch Record
            </div>
            <div className="font-display text-white text-3xl font-semibold tracking-tight mb-4">
                {batch.batchId}
            </div>

            <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-white/10 text-leaf-light border border-leaf-light/20">
                    {batch.product}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-white/8 text-white/60 border border-white/10">
                    {batch.location}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-amber-400/20 text-amber-200 border border-amber-400/25">
                    Permit: {batch.permit}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-white/8 text-white/50 border border-white/10">
                    Stage: {stageLabels[batch.stage] ?? "UNKNOWN"}
                </span>
            </div>
        </div>
    );
}