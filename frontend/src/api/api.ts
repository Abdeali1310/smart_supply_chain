import axios from "axios";
import type { BatchResponse } from "../types/batch";

const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://127.0.0.1:8000",
    timeout: 10000,
});

export const getBatch = async (id: string): Promise<BatchResponse> => {
    const res = await API.get<BatchResponse>(`/batch/${id}`);
    return res.data;
};

export const searchBatches = async (query: string) => {
    const res = await API.get(`/batches?q=${encodeURIComponent(query)}`);
    return res.data;
};