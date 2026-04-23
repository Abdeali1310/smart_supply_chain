export interface Batch {
    batchId: string;
    product: string;
    quantity: number;
    permit: string;
    location: string;
    currentOwner: string;
    stage: number;
    exists: boolean;
}

export interface HistoryItem {
    from: string;
    to: string;
    quantity: number;
    timestamp: number;
    actor: string;
}

export interface Insights {
    initialQuantity: number;
    finalQuantity: number;
    loss: number;
    lossPercent: number;
}

export interface BatchResponse {
    batch: Batch;
    history: HistoryItem[];
    insights: Insights;
}

