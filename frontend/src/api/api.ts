import axios from "axios";
import type { BatchResponse } from "../types/batch";

const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
});

export const getBatch = async (id: string) => {
    const res = await API.get<BatchResponse>(`/batch/${id}`);
    return res.data;
};