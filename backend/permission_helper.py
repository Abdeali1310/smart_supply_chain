def verify_role_permission(firebase_uid: str, required_role: str, db_path: str = "forest_chain.db") -> dict:
    """
    Verify a user has the required role or higher in the hierarchy.
    Returns dict with hasPermission, userRole, userLevel, requiredRole, requiredLevel
    """
    import sqlite3
    
    # Connect to database
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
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