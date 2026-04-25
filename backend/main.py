import os
import sqlite3
import hashlib
import secrets
from datetime import datetime
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, HTTPException, Header
from fastapi.security import HTTPBearer
from web3 import Web3
import json
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional
from pydantic import BaseModel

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
    private_key: str
    destination: str = ""
    certifications: str = ""
    remarks: str = ""

@app.post("/transfer/wholesaler")
def transfer_to_wholesaler(request: TransferRequest):
    """Transfer batch from PROCESSOR to WHOLESALER - requires PROCESSOR role or higher"""
    # Check permission first
    permission = check_user_permission(request.firebase_uid, "PROCESSOR")
    if not permission["hasPermission"]:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "Permission denied",
                "reason": permission["reason"],
                "userRole": permission["userRole"],
                "requiredRole": "PROCESSOR"
            }
        )
    
    try:
        batch_id = request.batch_id
        to_address = request.to_address
        quantity = request.quantity
        private_key = request.private_key
        
        if not all([batch_id, to_address, quantity, private_key]):
            raise HTTPException(status_code=400, detail="Missing required fields")
        
        account = w3.eth.account.from_key(private_key)
        
        if not to_address:
            raise HTTPException(status_code=400, detail="Destination address is required")
        
        tx = contract.functions.sendToWholesaler(
            batch_id,
            Web3.to_checksum_address(to_address),
            quantity
        ).build_transaction({
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "gas": 200000,
            "gasPrice": w3.eth.gas_price
        })
        
        signed_tx = account.sign_transaction(tx)
        tx_hash = w3.eth.send_raw_transaction(signed_tx.raw_transaction)
        
        return {"txHash": w3.to_hex(tx_hash), "status": "pending"}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/transfer/trader")
def transfer_to_trader(request: TransferRequest):
    """Transfer batch from DEPOT to TRADER - requires DEPOT role or higher"""
    permission = check_user_permission(request.firebase_uid, "DEPOT")
    if not permission["hasPermission"]:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "Permission denied",
                "reason": permission["reason"],
                "userRole": permission["userRole"],
                "requiredRole": "DEPOT"
            }
        )
    
    try:
        account = w3.eth.account.from_key(request.private_key)
        
        tx = contract.functions.sendToTrader(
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
        
        return {"txHash": w3.to_hex(tx_hash), "status": "pending"}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/transfer/processor")
def transfer_to_processor(request: TransferRequest):
    """Transfer batch from TRADER to PROCESSOR - requires TRADER role or higher"""
    permission = check_user_permission(request.firebase_uid, "TRADER")
    if not permission["hasPermission"]:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "Permission denied",
                "reason": permission["reason"],
                "userRole": permission["userRole"],
                "requiredRole": "TRADER"
            }
        )
    
    try:
        account = w3.eth.account.from_key(request.private_key)
        
        tx = contract.functions.sendToProcessor(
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
        
        return {"txHash": w3.to_hex(tx_hash), "status": "pending"}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class CreateBatchRequest(BaseModel):
    firebase_uid: str
    batch_id: str
    product: str  # bamboo, timber, tendu, herbs
    quantity: int
    permit_id: str
    gps_location: str
    depot_address: str  # harvester specifies which depot to send to
    private_key: str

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
        account = w3.eth.account.from_key(request.private_key)
        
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
            "gas": 300000,
            "gasPrice": w3.eth.gas_price
        })
        
        signed_tx = account.sign_transaction(tx)
        tx_hash = w3.eth.send_raw_transaction(signed_tx.raw_transaction)
        
        return {
            "txHash": w3.to_hex(tx_hash),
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
    """Get all registered depots with their wallet addresses"""
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT firebase_uid, username, wallet_address, created_at
        FROM user_wallets
        WHERE role = 'DEPOT'
        ORDER BY created_at DESC
    """)
    rows = cursor.fetchall()
    conn.close()
    
    depots = [
        {
            "firebaseUid": row["firebase_uid"],
            "username": row["username"] or f"Depot {i+1}",
            "walletAddress": row["wallet_address"],
            "createdAt": row["created_at"]
        }
        for i, row in enumerate(rows)
    ]
    
    return {"depots": depots}
