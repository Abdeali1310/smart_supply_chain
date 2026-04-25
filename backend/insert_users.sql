-- SQL to insert your real MetaMask addresses into the user_wallets table
-- Replace the wallet_address values with your actual MetaMask addresses

-- First, let's see what we have currently
SELECT * FROM user_wallets;

-- Insert or update DEPOT user (this is what your React dropdown will fetch)
INSERT OR REPLACE INTO user_wallets (firebase_uid, username, wallet_address, role, updated_at) 
VALUES (
    'depot_001', 
    'Main Depot', 
    '0xYourDepotAddress',  -- REPLACE with your real depot MetaMask address
    'DEPOT', 
    CURRENT_TIMESTAMP
);

-- Insert HARVESTER user
INSERT OR REPLACE INTO user_wallets (firebase_uid, username, wallet_address, role, updated_at) 
VALUES (
    'harvester_001', 
    'Forest Harvester 1', 
    '0xYourHarvesterAddress',  -- REPLACE with your real harvester MetaMask address
    'HARVESTER', 
    CURRENT_TIMESTAMP
);

-- Insert TRADER user
INSERT OR REPLACE INTO user_wallets (firebase_uid, username, wallet_address, role, updated_at) 
VALUES (
    'trader_001', 
    'Wood Trader 1', 
    '0xYourTraderAddress',  -- REPLACE with your real trader MetaMask address
    'TRADER', 
    CURRENT_TIMESTAMP
);

-- Insert PROCESSOR user
INSERT OR REPLACE INTO user_wallets (firebase_uid, username, wallet_address, role, updated_at) 
VALUES (
    'processor_001', 
    'Timber Processor 1', 
    '0xYourProcessorAddress',  -- REPLACE with your real processor MetaMask address
    'PROCESSOR', 
    CURRENT_TIMESTAMP
);

-- Insert WHOLESALER user
INSERT OR REPLACE INTO user_wallets (firebase_uid, username, wallet_address, role, updated_at) 
VALUES (
    'wholesaler_001', 
    'Wood Wholesaler 1', 
    '0xYourWholesalerAddress',  -- REPLACE with your real wholesaler MetaMask address
    'WHOLESALER', 
    CURRENT_TIMESTAMP
);

-- Insert EXPORTER user
INSERT OR REPLACE INTO user_wallets (firebase_uid, username, wallet_address, role, updated_at) 
VALUES (
    'exporter_001', 
    'Export Company 1', 
    '0xYourExporterAddress',  -- REPLACE with your real exporter MetaMask address
    'EXPORTER', 
    CURRENT_TIMESTAMP
);

-- Verify all were inserted
SELECT firebase_uid, username, wallet_address, role FROM user_wallets WHERE role IN ('DEPOT', 'HARVESTER', 'TRADER', 'PROCESSOR', 'WHOLESALER', 'EXPORTER');

-- Test the API query (this is what /api/depots will return)
SELECT firebase_uid, username, wallet_address, created_at 
FROM user_wallets 
WHERE role = 'DEPOT';
