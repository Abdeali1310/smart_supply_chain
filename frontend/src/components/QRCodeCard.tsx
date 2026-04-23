import { QRCodeCanvas } from "qrcode.react";

interface Props {
    batchId: string;
}

export default function QRCodeCard({ batchId }: Props) {
    const url = `https://multitude-handprint-appraiser.ngrok-free.dev/batch/${batchId}`;
    return (
        <div
            style={{
                border: "1px solid #333",
                padding: "20px",
                borderRadius: "12px",
                marginTop: "20px",
                textAlign: "center",
                background: "#111",
            }}
        >
            <h3>📱 Scan to Track</h3>

            <QRCodeCanvas value={url} size={180} />

            <p style={{ fontSize: "12px", marginTop: "10px", color: "#888" }}>
                {url}
            </p>
        </div>
    );
}