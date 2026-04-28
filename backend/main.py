import os
import sqlite3
import hashlib
import secrets
from datetime import datetime
from dotenv import load_dotenv

# Load from local .env file
load_dotenv()

from fastapi import FastAPI, HTTPException, Header
from fastapi.security import HTTPBearer
from web3 import Web3
import json
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional
from pydantic import BaseModel

# Private keys from local .env
HARVESTER_PRIVATE_KEY = os.getenv("PRIVATE_KEY_2")  # HARVESTER
DEPOT_PRIVATE_KEY = os.getenv("PRIVATE_KEY_3")  # DEPOT
TRADER_PRIVATE_KEY = os.getenv("PRIVATE_KEY_4")  # TRADER
PROCESSOR_PRIVATE_KEY = os.getenv("PRIVATE_KEY_5")  # PROCESSOR
WHOLESALER_PRIVATE_KEY = os.getenv("PRIVATE_KEY_6")  # WHOLESALER
EXPORTER_PRIVATE_KEY = os.getenv("PRIVATE_KEY_7")  # EXPORTER

class BootstrapRequest(BaseModel):
    firebase_uid: str
    wallet_address: str

app = FastAPI()

# ─── Database Setup ───
DATABASE_PATH = os.path.join(os.path.dirname(__file__), "forest_chain.db")

def get_db():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()
    
    # User-wallet-role mapping table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_wallets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            firebase_uid TEXT UNIQUE NOT NULL,
            username TEXT,
            wallet_address TEXT UNIQUE NOT NULL,
            role TEXT DEFAULT 'NONE',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Add username column if not exists (for existing databases)
    try:
        cursor.execute("ALTER TABLE user_wallets ADD COLUMN username TEXT")
    except:
        pass  # Column already exists
    
    # Role hierarchy table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS role_hierarchy (
        role TEXT PRIMARY KEY,
        level INTEGER NOT NULL
    )
    """)

    # Depots table - registered depot addresses for dropdown (no firebase_uid needed)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS depots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        wallet_address TEXT UNIQUE NOT NULL,
        location TEXT,
        contact_info TEXT,
        is_active BOOLEAN DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    # Batches table - track all created batches
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS batches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        batch_id TEXT UNIQUE NOT NULL,
        product TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        permit_id TEXT,
        gps_location TEXT,
        harvester_address TEXT NOT NULL,
        depot_address TEXT NOT NULL,
        stage INTEGER DEFAULT 0,
        tx_hash TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    # Insert role hierarchy if not exists
    roles = [
        ('NONE', 0),
        ('HARVESTER', 1),
        ('DEPOT', 2),
        ('TRADER', 3),
        ('PROCESSOR', 4),
        ('WHOLESALER', 5),
        ('EXPORTER', 6),
        ('ADMIN', 7)
    ]
    cursor.executemany(
        "INSERT OR IGNORE INTO role_hierarchy (role, level) VALUES (?, ?)",
        roles
    )
    
    conn.commit()
    conn.close()

# Initialize database on startup
init_db()

# CORS - split string to list
origins = os.getenv("FRONTEND_URLS", "http://localhost:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Connect to Sepolia via environment variable
RPC_URL = os.getenv("RPC_URL")
if not RPC_URL:
    raise ValueError("RPC_URL not set in environment")

w3 = Web3(Web3.HTTPProvider(RPC_URL))

# Load ABI
with open("../artifacts/contracts/ForestSupplyChain.sol/ForestSupplyChain.json") as f:
    abi = json.load(f)["abi"]

# Contract address from environment
CONTRACT_ADDRESS = os.getenv("CONTRACT_ADDRESS")
if not CONTRACT_ADDRESS:
    raise ValueError("CONTRACT_ADDRESS not set in environment")

contract = w3.eth.contract(
    address=Web3.to_checksum_address(CONTRACT_ADDRESS),
    abi=abi
)

def calculate_insights(history):
    if not history:
        return {
            "initialQuantity": 0,
            "finalQuantity": 0,
            "loss": 0,
            "lossPercent": 0
        }
    
    initial = history[0]["quantity"]
    final = history[-1]["quantity"]
    loss = initial - final
    
    return {
        "initialQuantity": initial,
        "finalQuantity": final,
        "loss": loss,
        "lossPercent": round((loss / initial) * 100, 2) if initial > 0 else 0
    }

@app.get("/api/batches")
@app.get("/batches")
def get_batches():
    """Get all batches from database"""
    print(">>> /batches endpoint HIT")
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT batch_id, product, quantity, permit_id, gps_location, 
                   harvester_address, depot_address, stage, tx_hash, created_at
             FROM batches ORDER BY created_at DESC
        """)
        rows = cursor.fetchall()
        conn.close()
        
        batches = []
        stage_names = ["Harvested", "At Depot", "With Trader", "Processed", "With Wholesaler", "Exported"]
        
        for row in rows:
            batches.append({
                "id": row[0],
                "batch_id": row[0],
                "forest_type": row[1],
                "product": row[1],
                "quantity": row[2],
                "permit_id": row[3],
                "gps_location": row[4],
                "harvester_address": row[5],
                "current_handler": row[6],
                "current_stage": row[7],
                "stage_name": stage_names[row[7]] if row[7] < len(stage_names) else f"Stage {row[7]}",
                "harvest_location": row[4] or "Unknown",
                "tx_hash": row[8],
                "created_at": row[9]
            })
        
        return {"data": batches, "count": len(batches)}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/batches/blockchain/{wallet_address}")
@app.get("/batches/blockchain/{wallet_address}")
def get_batches_for_wallet(wallet_address: str):
    """Get batches owned by a specific wallet (from database)"""
    print(f">>> /batches/blockchain endpoint HIT for {wallet_address}")
    try:
        conn = get_db()
        cursor = conn.cursor()
        
        # First ensure current_handler column exists
        try:
            cursor.execute("ALTER TABLE batches ADD COLUMN current_handler TEXT DEFAULT ''")
        except:
            pass  # Column may already exist
        
        # Query batches where current_handler matches the wallet
        cursor.execute("""
            SELECT batch_id, product, quantity, permit_id, gps_location, 
                   harvester_address, depot_address, stage, tx_hash, created_at, current_handler
            FROM batches 
            WHERE LOWER(current_handler) = LOWER(?) OR (current_handler = '' AND LOWER(depot_address) = LOWER(?))
            ORDER BY created_at DESC
        """, (wallet_address, wallet_address))
        rows = cursor.fetchall()
        conn.close()
        
        stage_names = ["Harvested", "At Depot", "With Trader", "Processed", "With Wholesaler", "Exported"]
        
        batches = []
        for row in rows:
            batches.append({
                "id": row[0],
                "batch_id": row[0],
                "forest_type": row[1],
                "product": row[1],
                "quantity": row[2],
                "permit_id": row[3],
                "gps_location": row[4],
                "harvester_address": row[5],
                "current_handler": row[10] or row[6],  # Use current_handler if set, else depot_address
                "current_stage": row[7],
                "stage_name": stage_names[row[7]] if row[7] < len(stage_names) else f"Stage {row[7]}",
                "harvest_location": row[4] or "Unknown",
                "tx_hash": row[8],
                "created_at": row[9]
            })
        
        return {"data": batches, "count": len(batches)}
        
    except Exception as e:
        print(f"Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/batches/my/{firebase_uid}")
def get_my_batches_via_firebase(firebase_uid: str):
    """Get batches owned by the current user's wallet from database"""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT wallet_address FROM user_wallets WHERE firebase_uid = ?", (firebase_uid,))
        row = cursor.fetchone()
        conn.close()
        
        if not row:
            raise HTTPException(status_code=404, detail="No wallet linked to user")
        
        wallet_address = row["wallet_address"]
        return get_batches_for_wallet(wallet_address)
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/batch/{batch_id}")
def get_batch(batch_id: str):
    try:
        # Check if batch exists
        batch = contract.functions.getBatch(batch_id).call()
        
        if not batch[7]:  # batch.exists is at index 7
            raise HTTPException(status_code=404, detail="Batch not found")
        
        # Get history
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
        
        insights = calculate_insights(structured_history)
        
        return {
            "batch": structured_batch,
            "history": structured_history,
            "insights": insights
        }
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching batch: {str(e)}")

@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "blockchain_connected": w3.is_connected()
    }

@app.post("/api/bootstrap/first-admin")
def bootstrap_first_admin(request: BootstrapRequest):
    """
    Bootstrap endpoint to create first admin - only works when no admin exists.
    Use with caution - only for initial setup!
    """
    firebase_uid = request.firebase_uid
    wallet_address = request.wallet_address
    
    if not firebase_uid or not wallet_address:
        raise HTTPException(status_code=400, detail="firebase_uid and wallet_address required")
    
    conn = get_db()
    cursor = conn.cursor()
    
    # Check if any admin exists
    cursor.execute("SELECT COUNT(*) as count FROM user_wallets WHERE role = 'ADMIN'")
    admin_count = cursor.fetchone()["count"]
    
    if admin_count > 0:
        conn.close()
        raise HTTPException(status_code=403, detail="Admin already exists. Use admin panel to assign roles.")
    
    # Check if user exists
    cursor.execute("SELECT id FROM user_wallets WHERE firebase_uid = ?", (firebase_uid,))
    existing = cursor.fetchone()
    
    if existing:
        # Update existing user to admin
        cursor.execute(
            "UPDATE user_wallets SET role = 'ADMIN', updated_at = CURRENT_TIMESTAMP WHERE firebase_uid = ?",
            (firebase_uid,)
        )
    else:
        # Create new admin user
        cursor.execute(
            "INSERT INTO user_wallets (firebase_uid, wallet_address, role) VALUES (?, ?, 'ADMIN')",
            (firebase_uid, wallet_address)
        )
    
    conn.commit()
    conn.close()
    
    return {"success": True, "message": "First admin created successfully!"}

# ─── Permission Helper Functions ───

def get_role_level(role: str) -> int:
    """Get the hierarchy level for a role"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT level FROM role_hierarchy WHERE role = ?", (role,))
    row = cursor.fetchone()
    conn.close()
    return row["level"] if row else 0

def check_user_permission(firebase_uid: str, required_role: str) -> dict:
    """
    Verify a user has the required role or higher in the hierarchy.
    Returns dict with hasPermission, userRole, userLevel, requiredRole, requiredLevel
    """
    conn = get_db()
    cursor = conn.cursor()
    
    # Get user's role level
    cursor.execute("""
        SELECT rh1.level as user_level, rh1.role as user_role
        FROM user_wallets uw
        JOIN role_hierarchy rh1 ON uw.role = rh1.role
        WHERE uw.firebase_uid = ?
    """, (firebase_uid,))
    user_row = cursor.fetchone()
    
    # Get required role level
    cursor.execute(
        "SELECT level FROM role_hierarchy WHERE role = ?",
        (required_role,)
    )
    required_row = cursor.fetchone()
    conn.close()
    
    if not user_row:
        return {
            "hasPermission": False,
            "userRole": None,
            "userLevel": None,
            "requiredRole": required_role,
            "requiredLevel": None,
            "reason": "User not found or no wallet linked"
        }
    
    if not required_row:
        return {
            "hasPermission": False,
            "userRole": user_row["user_role"],
            "userLevel": user_row["user_level"],
            "requiredRole": required_role,
            "requiredLevel": None,
            "reason": f"Invalid required role: {required_role}"
        }
    
    has_permission = user_row["user_level"] >= required_row["level"]
    
    return {
        "hasPermission": has_permission,
        "userRole": user_row["user_role"],
        "userLevel": user_row["user_level"],
        "requiredRole": required_role,
        "requiredLevel": required_row["level"],
        "reason": None if has_permission else f"Requires {required_role} or higher, user has {user_row['user_role']}"
    }

# ─── Role-Based Protected Transfer Endpoints ───

class TransferRequest(BaseModel):
    firebase_uid: str
    batch_id: str
    to_address: str
    quantity: int
    private_key: str = ""
    destination: str = ""
    certifications: str = ""
    remarks: str = ""

# Map role → expected stage and private key env var
TRANSFER_CONFIG = {
    "DEPOT":      {"expected_stage": 1, "next_stage": 2, "contract_fn": "sendToTrader",      "pk_env": "PRIVATE_KEY_3"},
    "TRADER":     {"expected_stage": 2, "next_stage": 3, "contract_fn": "sendToProcessor",    "pk_env": "PRIVATE_KEY_4"},
    "PROCESSOR":  {"expected_stage": 3, "next_stage": 4, "contract_fn": "sendToWholesaler",   "pk_env": "PRIVATE_KEY_5"},
    "WHOLESALER": {"expected_stage": 4, "next_stage": 5, "contract_fn": "sendToExporter",     "pk_env": "PRIVATE_KEY_6"},
}

STAGE_NAMES = ["Harvested", "At Depot", "With Trader", "Processed", "With Wholesaler", "Exported"]

def validate_batch_for_transfer(batch_id: str, firebase_uid: str, sender_role: str) -> dict:
    """
    Pre-validate batch before blockchain transaction:
    1. Batch exists in DB
    2. Batch is at the correct stage for the sender's role
    3. Sender's wallet is the current handler (ownership)
    Returns batch data dict if valid, raises HTTPException if not.
    """
    config = TRANSFER_CONFIG.get(sender_role)
    if not config:
        raise HTTPException(status_code=400, detail=f"Role {sender_role} cannot initiate transfers")
    
    conn = get_db()
    cursor = conn.cursor()
    
    # Get sender's wallet
    cursor.execute("SELECT wallet_address FROM user_wallets WHERE firebase_uid = ?", (firebase_uid,))
    user_row = cursor.fetchone()
    if not user_row:
        conn.close()
        raise HTTPException(status_code=404, detail="User wallet not found. Link your wallet first.")
    sender_wallet = user_row["wallet_address"]
    
    # First ensure current_handler column exists
    try:
        cursor.execute("ALTER TABLE batches ADD COLUMN current_handler TEXT DEFAULT ''")
    except:
        pass
    
    # Get batch from DB
    cursor.execute("""
        SELECT batch_id, product, quantity, stage, current_handler, depot_address
        FROM batches WHERE batch_id = ?
    """, (batch_id,))
    batch_row = cursor.fetchone()
    conn.close()
    
    if not batch_row:
        raise HTTPException(status_code=404, detail=f"Batch '{batch_id}' not found")
    
    batch_stage = batch_row["stage"]
    batch_quantity = batch_row["quantity"]
    # current_handler may be empty for newly created batches — fall back to depot_address
    current_handler = batch_row["current_handler"] or batch_row["depot_address"]
    
    # Check stage
    expected = config["expected_stage"]
    if batch_stage != expected:
        stage_name = STAGE_NAMES[batch_stage] if batch_stage < len(STAGE_NAMES) else f"Stage {batch_stage}"
        expected_name = STAGE_NAMES[expected] if expected < len(STAGE_NAMES) else f"Stage {expected}"
        raise HTTPException(
            status_code=400,
            detail=f"Batch is at '{stage_name}' (stage {batch_stage}), but must be at '{expected_name}' (stage {expected}) for {sender_role} to transfer"
        )
    
    # Check ownership
    if current_handler and sender_wallet and current_handler.lower() != sender_wallet.lower():
        raise HTTPException(
            status_code=403,
            detail=f"You do not own this batch. Current handler: {current_handler[:10]}..."
        )
    
    return {
        "batch_id": batch_row["batch_id"],
        "quantity": batch_quantity,
        "stage": batch_stage,
        "current_handler": current_handler,
    }

def sync_batch_to_db(batch_id: str, new_handler: str, new_stage: int, quantity: int, tx_hash_hex: str):
    """Sync batch stage and quantity after blockchain transfer"""
    try:
        conn = get_db()
        cursor = conn.cursor()
        
        # First ensure current_handler column exists
        try:
            cursor.execute("ALTER TABLE batches ADD COLUMN current_handler TEXT DEFAULT ''")
        except:
            pass  # Column may already exist
        
        # Update the current handler, stage, and quantity
        cursor.execute("""
            UPDATE batches 
            SET current_handler = ?, stage = ?, quantity = ?, tx_hash = ?, updated_at = CURRENT_TIMESTAMP
            WHERE batch_id = ?
        """, (new_handler, new_stage, quantity, tx_hash_hex, batch_id))
        conn.commit()
        conn.close()
        print(f"Synced batch {batch_id} to stage {new_stage}, handler {new_handler}, qty {quantity}")
    except Exception as e:
        print(f"Warning: Could not sync batch to DB: {e}")

def _execute_transfer(request: TransferRequest, sender_role: str, target_role_label: str):
    """
    Shared transfer logic for all role-specific endpoints.
    Validates ownership, stage, quantity, then executes blockchain tx.
    """
    # 1. Check role permission
    permission = check_user_permission(request.firebase_uid, sender_role)
    if not permission["hasPermission"]:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "Permission denied",
                "reason": permission["reason"],
                "userRole": permission["userRole"],
                "requiredRole": sender_role
            }
        )
    
    # 2. Pre-validate batch (stage + ownership)
    batch_data = validate_batch_for_transfer(request.batch_id, request.firebase_uid, sender_role)
    
    # 3. Validate quantity
    if request.quantity <= 0:
        raise HTTPException(status_code=400, detail="Quantity must be greater than 0")
    if request.quantity > batch_data["quantity"]:
        raise HTTPException(
            status_code=400,
            detail=f"Quantity {request.quantity} exceeds batch quantity {batch_data['quantity']}"
        )
    
    if not request.to_address:
        raise HTTPException(status_code=400, detail=f"Destination {target_role_label} address is required")
    
    # 4. Execute blockchain transaction
    config = TRANSFER_CONFIG[sender_role]
    pk_env_key = config["pk_env"]
    pk = request.private_key if request.private_key else os.getenv(pk_env_key)
    if not pk:
        raise HTTPException(status_code=400, detail=f"No private key configured for {sender_role} role")
    
    try:
        account = w3.eth.account.from_key(pk)
        contract_fn = getattr(contract.functions, config["contract_fn"])
        
        tx = contract_fn(
            request.batch_id,
            Web3.to_checksum_address(request.to_address),
            request.quantity
        ).build_transaction({
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "gas": 200000,
            "gasPrice": w3.eth.gas_price
        })
        
        signed_tx = account.sign_transaction(tx)
        tx_hash = w3.eth.send_raw_transaction(signed_tx.raw_transaction)
        tx_hash_hex = w3.to_hex(tx_hash)
        
        # Sync to database
        sync_batch_to_db(request.batch_id, request.to_address, config["next_stage"], request.quantity, tx_hash_hex)
        
        return {"txHash": tx_hash_hex, "status": "pending"}
        
    except HTTPException:
        raise
    except Exception as e:
        error_msg = str(e)
        # Parse common smart contract revert reasons for better UX
        if "Not batch owner" in error_msg:
            raise HTTPException(status_code=403, detail="Smart contract rejected: you are not the batch owner on-chain")
        if "Batch must be at" in error_msg:
            raise HTTPException(status_code=400, detail=f"Smart contract rejected: batch is at wrong stage")
        if "Cannot exceed batch quantity" in error_msg:
            raise HTTPException(status_code=400, detail="Smart contract rejected: quantity exceeds batch amount")
        raise HTTPException(status_code=500, detail=error_msg)

@app.post("/transfer/trader")
def transfer_to_trader(request: TransferRequest):
    """Transfer batch from DEPOT to TRADER - requires DEPOT role, batch at stage 1, sender owns batch"""
    return _execute_transfer(request, "DEPOT", "TRADER")

@app.post("/transfer/processor")
def transfer_to_processor(request: TransferRequest):
    """Transfer batch from TRADER to PROCESSOR - requires TRADER role, batch at stage 2, sender owns batch"""
    return _execute_transfer(request, "TRADER", "PROCESSOR")

@app.post("/transfer/wholesaler")
def transfer_to_wholesaler(request: TransferRequest):
    """Transfer batch from PROCESSOR to WHOLESALER - requires PROCESSOR role, batch at stage 3, sender owns batch"""
    return _execute_transfer(request, "PROCESSOR", "WHOLESALER")

@app.post("/transfer/exporter")
def transfer_to_exporter(request: TransferRequest):
    """Transfer batch from WHOLESALER to EXPORTER - requires WHOLESALER role, batch at stage 4, sender owns batch"""
    return _execute_transfer(request, "WHOLESALER", "EXPORTER")

class CreateBatchRequest(BaseModel):
    firebase_uid: str
    batch_id: str
    product: str  # bamboo, timber, tendu, herbs
    quantity: int
    permit_id: str
    gps_location: str
    depot_address: str  # harvester specifies which depot to send to
    private_key: str = ""  # Optional - uses env if not provided

@app.post("/batch/create")
def create_batch(request: CreateBatchRequest):
    """Create a new batch - requires HARVESTER role"""
    permission = check_user_permission(request.firebase_uid, "HARVESTER")
    if not permission["hasPermission"]:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "Permission denied",
                "reason": permission["reason"],
                "userRole": permission["userRole"],
                "requiredRole": "HARVESTER"
            }
        )
    
    try:
        # Use private key from env if not provided in request
        pk = request.private_key if request.private_key else HARVESTER_PRIVATE_KEY
        if not pk:
            raise HTTPException(status_code=500, detail="No private key configured")
        
        account = w3.eth.account.from_key(pk)
        
        tx = contract.functions.createBatch(
            request.batch_id,
            request.product,
            request.quantity,
            request.permit_id,
            request.gps_location,
            Web3.to_checksum_address(request.depot_address)
        ).build_transaction({
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "gas": 500000,
            "gasPrice": w3.eth.gas_price
        })
        
        signed_tx = account.sign_transaction(tx)
        tx_hash = w3.eth.send_raw_transaction(signed_tx.raw_transaction)
        tx_hash_hex = w3.to_hex(tx_hash)
        
        # Save batch to database
        try:
            conn = get_db()
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO batches (batch_id, product, quantity, permit_id, gps_location, harvester_address, depot_address, stage, tx_hash)
                VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
            """, (request.batch_id, request.product, request.quantity, request.permit_id, 
                  request.gps_location, account.address, request.depot_address, tx_hash_hex))
            conn.commit()
            conn.close()
        except Exception as db_err:
            print(f"Warning: Could not save batch to DB: {db_err}")
        
        return {
            "txHash": tx_hash_hex,
            "status": "pending",
            "batchId": request.batch_id
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ─── Wallet Linking & Role Management Endpoints ───

class LinkWalletRequest(BaseModel):
    firebaseUid: str
    walletAddress: str
    username: str = ""  # Username from Firebase
    signature: str = ""  # Signature proving ownership of wallet (optional for demo)

class AssignRoleRequest(BaseModel):
    firebaseUid: str
    role: str
    adminApiKey: str

def verify_admin(api_key: str) -> bool:
    admin_key = os.getenv("ADMIN_API_KEY", "")
    return bool(admin_key and api_key == admin_key)

@app.get("/api/wallet/link-status/{firebase_uid}")
def get_wallet_link_status(firebase_uid: str):
    """Check if a Firebase user has linked a wallet, and if that wallet is currently connected"""
    conn = get_db()
    cursor = conn.cursor()
    
    # Get user's stored wallet
    cursor.execute(
        "SELECT wallet_address, role, username, created_at FROM user_wallets WHERE firebase_uid = ?",
        (firebase_uid,)
    )
    row = cursor.fetchone()
    conn.close()
    
    if row:
        return {
            "linked": True,
            "walletAddress": row["wallet_address"],
            "role": row["role"],
            "username": row["username"] or "",
            "createdAt": row["created_at"]
        }
    return {"linked": False, "walletAddress": None, "role": None, "username": ""}

@app.get("/api/wallet/check-address/{wallet_address}")
def check_wallet_address(wallet_address: str):
    """Check if a wallet address is linked to any user"""
    if not Web3.is_address(wallet_address):
        raise HTTPException(status_code=400, detail="Invalid wallet address")
    
    checksum_address = Web3.to_checksum_address(wallet_address)
    
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute(
        "SELECT firebase_uid, role FROM user_wallets WHERE wallet_address = ?",
        (checksum_address,)
    )
    row = cursor.fetchone()
    conn.close()
    
    if row:
        return {
            "linked": True,
            "firebaseUid": row["firebase_uid"],
            "role": row["role"]
        }
    return {"linked": False, "firebaseUid": None, "role": None}

@app.post("/api/wallet/link")
def link_wallet(request: LinkWalletRequest):
    """Link a wallet address to a Firebase user"""
    # Validate wallet address format
    if not Web3.is_address(request.walletAddress):
        raise HTTPException(status_code=400, detail="Invalid wallet address")
    
    checksum_address = Web3.to_checksum_address(request.walletAddress)
    
    conn = get_db()
    cursor = conn.cursor()
    
    # Check if this SAME user already has this wallet - just return success
    cursor.execute(
        "SELECT firebase_uid, username FROM user_wallets WHERE wallet_address = ?",
        (checksum_address,)
    )
    existing = cursor.fetchone()
    
    if existing and existing["firebase_uid"] == request.firebaseUid:
        # Same user, same wallet - just return success
        conn.close()
        return {
            "success": True,
            "walletAddress": checksum_address,
            "username": existing["username"] or request.username or "",
            "message": "Wallet already linked to this user"
        }
    
    # Check if wallet linked to DIFFERENT user
    if existing and existing["firebase_uid"] != request.firebaseUid:
        conn.close()
        raise HTTPException(status_code=409, detail="Wallet already linked to another user")
    
    # Insert or update
    cursor.execute("""
        INSERT INTO user_wallets (firebase_uid, username, wallet_address, role)
        VALUES (?, ?, ?, 'NONE')
        ON CONFLICT(firebase_uid) DO UPDATE SET
            username = COALESCE(excluded.username, user_wallets.username),
            wallet_address = excluded.wallet_address,
            updated_at = CURRENT_TIMESTAMP
    """, (request.firebaseUid, request.username or "", checksum_address))
    
    conn.commit()
    conn.close()
    
    return {
        "success": True,
        "walletAddress": checksum_address,
        "message": "Wallet linked successfully"
    }

@app.get("/api/user/role/{firebase_uid}")
def get_user_role(firebase_uid: str):
    """Get the role of a user"""
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute(
        "SELECT wallet_address, role, username FROM user_wallets WHERE firebase_uid = ?",
        (firebase_uid,)
    )
    row = cursor.fetchone()
    conn.close()
    
    if not row:
        return {"role": "NONE", "walletAddress": None, "username": None}
    
    return {
        "role": row["role"],
        "walletAddress": row["wallet_address"],
        "username": row["username"]
    }

@app.get("/api/check-permission/{firebase_uid}")
def check_permission(firebase_uid: str, required_role: str):
    """Check if user has required role or higher"""
    conn = get_db()
    cursor = conn.cursor()
    
    # Get user's role level
    cursor.execute("""
        SELECT rh1.level as user_level
        FROM user_wallets uw
        JOIN role_hierarchy rh1 ON uw.role = rh1.role
        WHERE uw.firebase_uid = ?
    """, (firebase_uid,))
    user_row = cursor.fetchone()
    
    # Get required role level
    cursor.execute(
        "SELECT level FROM role_hierarchy WHERE role = ?",
        (required_role,)
    )
    required_row = cursor.fetchone()
    conn.close()
    
    if not user_row:
        return {"hasPermission": False, "reason": "User not found or no wallet linked"}
    
    if not required_row:
        return {"hasPermission": False, "reason": "Invalid required role"}
    
    has_permission = user_row["user_level"] >= required_row["level"]
    
    return {
        "hasPermission": has_permission,
        "userLevel": user_row["user_level"],
        "requiredLevel": required_row["level"]
    }

@app.post("/api/users/assign-role")
def assign_role(request: AssignRoleRequest, admin_api_key: str = Header(alias="x-admin-api-key")):
    """Admin assigns a role to a user"""
    if not verify_admin(admin_api_key):
        raise HTTPException(status_code=403, detail="Invalid admin API key")
    
    valid_roles = ['NONE', 'HARVESTER', 'DEPOT', 'TRADER', 'PROCESSOR', 'WHOLESALER', 'EXPORTER', 'ADMIN']
    if request.role not in valid_roles:
        raise HTTPException(status_code=400, detail=f"Invalid role. Must be one of: {valid_roles}")
    
    conn = get_db()
    cursor = conn.cursor()
    
    # Check if user exists
    cursor.execute(
        "SELECT id FROM user_wallets WHERE firebase_uid = ?",
        (request.firebaseUid,)
    )
    user_exists = cursor.fetchone()
    
    if not user_exists:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found. User must link a wallet first.")
    
    cursor.execute(
        "UPDATE user_wallets SET role = ?, updated_at = CURRENT_TIMESTAMP WHERE firebase_uid = ?",
        (request.role, request.firebaseUid)
    )
    conn.commit()
    conn.close()
    
    return {"success": True, "role": request.role}

@app.get("/api/users")
def list_users(admin_api_key: str = Header(alias="x-admin-api-key")):
    """List all users (admin only)"""
    if not verify_admin(admin_api_key):
        raise HTTPException(status_code=403, detail="Invalid admin API key")
    
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT firebase_uid, username, wallet_address, role, created_at, updated_at
        FROM user_wallets
        ORDER BY created_at DESC
    """)
    rows = cursor.fetchall()
    conn.close()
    
    users = [
        {
            "firebaseUid": row["firebase_uid"],
            "username": row["username"] or "",
            "walletAddress": row["wallet_address"],
            "role": row["role"],
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"]
        }
        for row in rows
    ]
    
    return {"users": users}

@app.get("/api/roles")
def list_roles():
    """List all available roles"""
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute("SELECT role, level FROM role_hierarchy ORDER BY level")
    rows = cursor.fetchall()
    conn.close()
    
    return {
        "roles": [
        {"name": row["role"], "level": row["level"]}
        for row in rows
    ]
}

@app.get("/api/depots")
def get_registered_depots():
    """Get all registered depots from the depots table"""
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT name, wallet_address, location, contact_info, is_active, created_at
        FROM depots
        WHERE is_active = 1
        ORDER BY created_at DESC
    """)
    rows = cursor.fetchall()
    conn.close()
    
    depots = [
        {
            "firebaseUid": f"depot_{i+1}",
            "username": row["name"],
            "walletAddress": row["wallet_address"],
            "location": row["location"] or "",
            "contactInfo": row["contact_info"] or "",
            "createdAt": row["created_at"]
        }
        for i, row in enumerate(rows)
    ]
    return {"depots": depots}

class RegisterDepotRequest(BaseModel):
    name: str
    wallet_address: str
    location: str = ""
    contact_info: str = ""

@app.post("/api/depots/register")
def register_depot(request: RegisterDepotRequest):
    """Register a new depot"""
    if not Web3.is_address(request.wallet_address):
        raise HTTPException(status_code=400, detail="Invalid wallet address")
    
    checksum_address = Web3.to_checksum_address(request.wallet_address)
    
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute("""
        INSERT INTO depots (name, wallet_address, location, contact_info)
        VALUES (?, ?, ?, ?)
    """, (request.name, checksum_address, request.location, request.contact_info))
    
    conn.commit()
    depot_id = cursor.lastrowid
    conn.close()
    
    return {"success": True, "depotId": depot_id, "walletAddress": checksum_address}

@app.get("/api/users/by-role/{role}")
def get_users_by_role(role: str):
    """Get all users with a specific role - used for transfer dropdowns"""
    valid_roles = ['HARVESTER', 'DEPOT', 'TRADER', 'PROCESSOR', 'WHOLESALER', 'EXPORTER']
    role = role.upper()
    if role not in valid_roles:
        raise HTTPException(status_code=400, detail=f"Invalid role. Must be one of: {valid_roles}")
    
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT firebase_uid, username, wallet_address, role, created_at
        FROM user_wallets
        WHERE role = ?
        ORDER BY username ASC
    """, (role,))
    rows = cursor.fetchall()
    conn.close()
    
    users = [
        {
            "firebaseUid": row["firebase_uid"],
            "username": row["username"] or row["firebase_uid"],
            "walletAddress": row["wallet_address"],
            "role": row["role"],
            "createdAt": row["created_at"]
        }
        for row in rows
    ]
    return {"users": users, "count": len(users)}

# ─── Role-specific batch filtering ────────────────────────

ROLE_EXPECTED_STAGE = {
    "DEPOT": 1,
    "TRADER": 2,
    "PROCESSOR": 3,
    "WHOLESALER": 4,
}

@app.get("/api/batches/transferable/{firebase_uid}")
def get_transferable_batches(firebase_uid: str):
    """
    Get batches that the user can transfer based on:
    1. User's role determines expected stage
    2. User's wallet must be the current handler (ownership)
    Returns only batches ready for transfer by this specific user.
    """
    conn = get_db()
    cursor = conn.cursor()
    
    # Get user's role and wallet
    cursor.execute("""
        SELECT wallet_address, role FROM user_wallets WHERE firebase_uid = ?
    """, (firebase_uid,))
    user_row = cursor.fetchone()
    
    if not user_row:
        conn.close()
        return {"data": [], "count": 0, "reason": "User not found"}
    
    user_role = user_row["role"]
    user_wallet = user_row["wallet_address"]
    
    expected_stage = ROLE_EXPECTED_STAGE.get(user_role)
    if expected_stage is None:
        conn.close()
        return {"data": [], "count": 0, "reason": f"Role {user_role} cannot transfer batches"}
    
    # First ensure current_handler column exists
    try:
        cursor.execute("ALTER TABLE batches ADD COLUMN current_handler TEXT DEFAULT ''")
    except:
        pass
    
    # Get batches at the correct stage owned by this user
    cursor.execute("""
        SELECT batch_id, product, quantity, permit_id, gps_location, 
               harvester_address, depot_address, stage, tx_hash, created_at, current_handler
        FROM batches 
        WHERE stage = ? AND (
            LOWER(current_handler) = LOWER(?) 
            OR (current_handler = '' AND LOWER(depot_address) = LOWER(?))
        )
        ORDER BY created_at DESC
    """, (expected_stage, user_wallet, user_wallet))
    rows = cursor.fetchall()
    conn.close()
    
    stage_names = ["Harvested", "At Depot", "With Trader", "Processed", "With Wholesaler", "Exported"]
    
    batches = []
    for row in rows:
        batches.append({
            "id": row["batch_id"],
            "batch_id": row["batch_id"],
            "forest_type": row["product"],
            "product": row["product"],
            "quantity": row["quantity"],
            "permit_id": row["permit_id"],
            "gps_location": row["gps_location"],
            "harvester_address": row["harvester_address"],
            "current_handler": row["current_handler"] or row["depot_address"],
            "current_stage": row["stage"],
            "stage_name": stage_names[row["stage"]] if row["stage"] < len(stage_names) else f"Stage {row['stage']}",
            "harvest_location": row["gps_location"] or "Unknown",
            "tx_hash": row["tx_hash"],
            "created_at": row["created_at"]
        })
    
    return {"data": batches, "count": len(batches)}

