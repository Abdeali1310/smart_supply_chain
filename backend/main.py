from fastapi import FastAPI
from web3 import Web3
import json
from dotenv import load_dotenv
from fastapi.middleware.cors import CORSMiddleware
import os

load_dotenv()
app = FastAPI()
origins = os.getenv("FRONTEND_URLS")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# 🔹 Connect to Sepolia
RPC_URL = "https://eth-sepolia.g.alchemy.com/v2/PHKuI6nVNd93HNasK3YRK"   # same as Hardhat
w3 = Web3(Web3.HTTPProvider(RPC_URL))

# 🔹 Load ABI
with open("../artifacts/contracts/ForestSupplyChain.sol/ForestSupplyChain.json") as f:
    abi = json.load(f)["abi"]

# 🔹 Contract
contract = w3.eth.contract(
    address=Web3.to_checksum_address("0x92a3bde5a2dAd4D1F1069a28Ee6523C506c3bCF6"),
    abi=abi
)

def calculate_insights(history):
    initial = history[0]["quantity"]
    final = history[-1]["quantity"]

    loss = initial - final

    return {
        "initialQuantity": initial,
        "finalQuantity": final,
        "loss": loss,
        "lossPercent": round((loss / initial) * 100, 2)
    }

# 👇 YOUR API
@app.get("/batch/{batch_id}")
def get_batch(batch_id: str):
    batch = contract.functions.getBatch(batch_id).call()
    history = contract.functions.getBatchHistory(batch_id).call()

    structured_batch = {
        "batchId": batch[0],
        "product": batch[1],
        "quantity": int(batch[2]),
        "permit": batch[3],
        "location": batch[4],
        "currentOwner": batch[5],
        "stage": int(batch[6]),
        "exists": batch[7]
    }

    structured_history = []

    for h in history:
        structured_history.append({
            "from": h[1],
            "to": h[2],
            "quantity": int(h[3]),
            "timestamp": int(h[4]),
            "actor": h[5]
        })

    # 👇 USE IT HERE
    insights = calculate_insights(structured_history)

    return {
        "batch": structured_batch,
        "history": structured_history,
        "insights": insights
    }