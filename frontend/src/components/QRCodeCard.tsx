import { QRCodeCanvas } from "qrcode.react";

interface Props {
    batchId: string;
}

export default function QRCodeCard({ batchId }: Props) {
    // Use dynamic origin for QR code URL
    const baseUrl = typeof window !== "undefined" 
        ? window.location.origin 
        : "http://localhost:5173";
    const url = `${baseUrl}/batch/${batchId}`;

    return (
        <div className="bg-ink rounded-2xl p-6">
            <h3 className="font-display text-lg text-white mb-4">📱 Scan to Track</h3>
            
            <div className="flex justify-center mb-4">
                <div className="bg-white p-3 rounded-xl">
                    <QRCodeCanvas value={url} size={160} />
                </div>
            </div>
            
            <p className="text-xs text-stone-400 font-mono break-all">
                {url}
            </p>
        </div>
    );
}