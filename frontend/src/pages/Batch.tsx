import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getBatch } from "../api/api";
import type { BatchResponse } from "../types/batch";
import TopBar from "../components/TopBar";
import BatchHero from "../components/BatchHero";
import InsightStats from "../components/InsightsStats";
import QRCodeCard from "../components/QRCodeCard";

export default function Batch() {
    const { id } = useParams<{ id: string }>();
    const [data, setData] = useState<BatchResponse | null>(null);

    useEffect(() => {
        if (id) {
            getBatch(id).then(setData);
        }
    }, [id]);

    if (!data) return <div>Loading...</div>;

    const { batch, history, insights } = data;

    return (
        <div className="max-w-2xl mx-auto px-5 py-10">
            <TopBar />
            <BatchHero batch={batch} />
            <InsightStats insights={insights} />
            <QRCodeCard batchId={batch.batchId} />
        </div>
    );
}