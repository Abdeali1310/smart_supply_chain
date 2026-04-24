import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getBatch } from "../api/api";
import type { BatchResponse } from "../types/batch";
import TopBar from "../components/TopBar";
import BatchHero from "../components/BatchHero";
import InsightStats from "../components/InsightsStats";
import QRCodeCard from "../components/QRCodeCard";
import JourneyTimeline from "../components/JourneyTimeline";

export default function Batch() {
    const { id } = useParams<{ id: string }>();
    const [data, setData] = useState<BatchResponse | null>(null);
    const [error, setError] = useState<string>("");

    useEffect(() => {
        if (id) {
            getBatch(id)
                .then(setData)
                .catch((err) => {
                    console.error(err);
                    setError("Batch not found or invalid batch ID");
                });
        }
    }, [id]);

    if (error) {
        return (
            <div className="max-w-2xl mx-auto px-5 py-10">
                <TopBar />
                <div className="bg-bark/10 rounded-2xl p-8 border border-bark/30 text-center">
                    <span className="text-4xl mb-4 block">🔍</span>
                    <h2 className="font-display text-xl text-bark mb-2">Batch Not Found</h2>
                    <p className="text-ink-mid">{error}</p>
                </div>
            </div>
        );
    }

    if (!data) return (
        <div className="max-w-2xl mx-auto px-5 py-10">
            <TopBar />
            <div className="animate-pulse space-y-4">
                <div className="h-32 bg-stone-200 rounded-2xl" />
                <div className="h-24 bg-stone-200 rounded-xl" />
                <div className="h-16 bg-stone-200 rounded-xl" />
            </div>
        </div>
    );

    const { batch, history, insights } = data;

    return (
        <div className="max-w-2xl mx-auto px-5 py-10 space-y-6">
            <TopBar />
            <BatchHero batch={batch} />
            <InsightStats insights={insights} />
            <JourneyTimeline history={history} />
            <QRCodeCard batchId={batch.batchId} />
        </div>
    );
}