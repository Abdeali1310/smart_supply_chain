// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract ForestSupplyChain {

    // ─── Roles ───────────────────────────────────────────────
    enum Role { NONE, HARVESTER, DEPOT, TRADER, PROCESSOR, WHOLESALER, EXPORTER, AUTHORITY }

    // ─── Stage tracking ───────────────────────────────────────
    // 0=harvested, 1=depot, 2=trader, 3=processor, 4=wholesaler, 5=exporter
    string[6] public stageNames = ["HARVESTED", "DEPOT", "TRADER", "PROCESSOR", "WHOLESALER", "EXPORTER"];

    // ─── Data structures ─────────────────────────────────────
    struct Batch {
        string batchId;
        string product;        // bamboo, timber, tendu, herbs
        uint quantity;
        string permitId;       // forest dept permit number
        string gpsLocation;    // "lat,lng" at harvest point
        address currentOwner;
        uint8 stage;           // 0=harvested, 1=depot, 2=trader, 3=processor, 4=wholesaler, 5=exporter
        bool exists;
    }

    struct Record {
        string batchId;
        string fromStage;
        string toStage;
        uint quantity;
        uint timestamp;
        address actor;
    }

    // ─── State ───────────────────────────────────────────────
    address public owner;
    mapping(address => Role) public roles;
    mapping(string => Batch) public batches;
    mapping(string => Record[]) public batchHistory;
    string[] public allBatchIds;
    mapping(string => bool) public batchIdExists;

    // ─── Events (needed for backend to listen) ───────────────
    event BatchCreated(string batchId, string product, uint quantity, address harvester);
    event BatchTransferred(string batchId, string fromStage, string toStage, address actor);
    event RoleAssigned(address user, Role role);

    // ─── Constructor ─────────────────────────────────────────
    constructor() {
        owner = msg.sender;
        roles[msg.sender] = Role.AUTHORITY;
    }

    // ─── Modifiers ───────────────────────────────────────────
    modifier onlyOwner() {
        require(msg.sender == owner, "Not contract owner");
        _;
    }

    modifier onlyRole(Role _role) {
        require(roles[msg.sender] == _role, "Unauthorized role");
        _;
    }

    modifier batchExists(string memory batchId) {
        require(batches[batchId].exists, "Batch does not exist");
        _;
    }

    modifier onlyBatchOwner(string memory batchId) {
        require(batches[batchId].currentOwner == msg.sender, "Not batch owner");
        _;
    }

    // ─── Role management ─────────────────────────────────────
    function assignRole(address user, Role role) public onlyOwner {
        roles[user] = role;
        emit RoleAssigned(user, role);
    }

    function removeRole(address user) public onlyOwner {
        roles[user] = Role.NONE;
    }

    // ─── Step 1: Harvester creates batch ─────────────────────
    // Harvester pushes to a depot address directly.
    // Ownership transfers to depot immediately on creation.
    function createBatch(
        string memory batchId,
        string memory product,
        uint quantity,
        string memory permitId,
        string memory gpsLocation,
        address depotAddress          // harvester specifies which depot
    ) public onlyRole(Role.HARVESTER) {
        require(!batches[batchId].exists, "Batch already exists");
        require(roles[depotAddress] == Role.DEPOT, "Target must be a depot");
        require(quantity > 0, "Quantity must be > 0");

        batches[batchId] = Batch({
            batchId: batchId,
            product: product,
            quantity: quantity,
            permitId: permitId,
            gpsLocation: gpsLocation,
            currentOwner: depotAddress,   // ownership goes to depot immediately
            stage: 1,
            exists: true
        });
        
        if (!batchIdExists[batchId]) {
            allBatchIds.push(batchId);
            batchIdExists[batchId] = true;
        }

        batchHistory[batchId].push(Record({
            batchId: batchId,
            fromStage: "HARVESTER",
            toStage: "DEPOT",
            quantity: quantity,
            timestamp: block.timestamp,
            actor: msg.sender
        }));

        emit BatchCreated(batchId, product, quantity, msg.sender);
        emit BatchTransferred(batchId, "HARVESTER", "DEPOT", msg.sender);
    }

    // ─── Step 2: Depot sends to trader ───────────────────────
    function sendToTrader(
        string memory batchId,
        address traderAddress,
        uint quantityReceived           // actual quantity received at depot
    ) public
      onlyRole(Role.DEPOT)
      batchExists(batchId)
      onlyBatchOwner(batchId)
    {
        require(batches[batchId].stage == 1, "Batch must be at DEPOT stage");
        require(roles[traderAddress] == Role.TRADER, "Target must be a trader");
        require(quantityReceived > 0, "Quantity must be > 0");
        require(quantityReceived <= batches[batchId].quantity, "Cannot exceed batch quantity");

        // Flag anomaly if >5% loss in transit
        bool anomaly = quantityReceived < (batches[batchId].quantity * 95 / 100);

        batches[batchId].currentOwner = traderAddress;
        batches[batchId].quantity = quantityReceived;  // update to actual received
        batches[batchId].stage = 2;

        batchHistory[batchId].push(Record({
            batchId: batchId,
            fromStage: anomaly ? "DEPOT[ANOMALY]" : "DEPOT",
            toStage: "TRADER",
            quantity: quantityReceived,
            timestamp: block.timestamp,
            actor: msg.sender
        }));

        emit BatchTransferred(batchId, "DEPOT", "TRADER", msg.sender);
    }

    // ─── Step 3: Trader sends to processor ───────────────────
    function sendToProcessor(
        string memory batchId,
        address processorAddress,
        uint quantityReceived
    ) public
      onlyRole(Role.TRADER)
      batchExists(batchId)
      onlyBatchOwner(batchId)
    {
        require(batches[batchId].stage == 2, "Batch must be at TRADER stage");
        require(roles[processorAddress] == Role.PROCESSOR, "Target must be processor");
        require(quantityReceived > 0, "Quantity must be > 0");
        require(quantityReceived <= batches[batchId].quantity, "Cannot exceed batch quantity");

        bool anomaly = quantityReceived < (batches[batchId].quantity * 95 / 100);

        batches[batchId].currentOwner = processorAddress;
        batches[batchId].quantity = quantityReceived;
        batches[batchId].stage = 3;

        batchHistory[batchId].push(Record({
            batchId: batchId,
            fromStage: anomaly ? "TRADER[ANOMALY]" : "TRADER",
            toStage: "PROCESSOR",
            quantity: quantityReceived,
            timestamp: block.timestamp,
            actor: msg.sender
        }));

        emit BatchTransferred(batchId, "TRADER", "PROCESSOR", msg.sender);
    }

    // ─── Step 4: Processor sends to wholesaler ───────────────
    function sendToWholesaler(
        string memory batchId,
        address wholesalerAddress,
        uint quantityReceived
    ) public
      onlyRole(Role.PROCESSOR)
      batchExists(batchId)
      onlyBatchOwner(batchId)
    {
        require(batches[batchId].stage == 3, "Batch must be at PROCESSOR stage");
        require(roles[wholesalerAddress] == Role.WHOLESALER, "Target must be wholesaler");
        require(quantityReceived > 0, "Quantity must be > 0");
        require(quantityReceived <= batches[batchId].quantity, "Cannot exceed batch quantity");

        bool anomaly = quantityReceived < (batches[batchId].quantity * 95 / 100);

        batches[batchId].currentOwner = wholesalerAddress;
        batches[batchId].quantity = quantityReceived;
        batches[batchId].stage = 4;

        batchHistory[batchId].push(Record({
            batchId: batchId,
            fromStage: anomaly ? "PROCESSOR[ANOMALY]" : "PROCESSOR",
            toStage: "WHOLESALER",
            quantity: quantityReceived,
            timestamp: block.timestamp,
            actor: msg.sender
        }));

        emit BatchTransferred(batchId, "PROCESSOR", "WHOLESALER", msg.sender);
    }

    // ─── Step 5: Wholesaler sends to exporter (final stage) ───
    function sendToExporter(
        string memory batchId,
        address exporterAddress,
        uint quantityReceived
    ) public
      onlyRole(Role.WHOLESALER)
      batchExists(batchId)
      onlyBatchOwner(batchId)
    {
        require(batches[batchId].stage == 4, "Batch must be at WHOLESALER stage");
        require(roles[exporterAddress] == Role.EXPORTER, "Target must be exporter");
        require(quantityReceived > 0, "Quantity must be > 0");
        require(quantityReceived <= batches[batchId].quantity, "Cannot exceed batch quantity");

        bool anomaly = quantityReceived < (batches[batchId].quantity * 95 / 100);

        batches[batchId].currentOwner = exporterAddress;
        batches[batchId].quantity = quantityReceived;
        batches[batchId].stage = 5;  // Final stage

        batchHistory[batchId].push(Record({
            batchId: batchId,
            fromStage: anomaly ? "WHOLESALER[ANOMALY]" : "WHOLESALER",
            toStage: "EXPORTER",
            quantity: quantityReceived,
            timestamp: block.timestamp,
            actor: msg.sender
        }));

        emit BatchTransferred(batchId, "WHOLESALER", "EXPORTER", msg.sender);
    }

    // ─── View functions (free, no gas) ───────────────────────
    function getBatch(string memory batchId)
        public view batchExists(batchId) returns (Batch memory)
    {
        return batches[batchId];
    }

    function getBatchHistory(string memory batchId)
        public view batchExists(batchId) returns (Record[] memory)
    {
        return batchHistory[batchId];
    }

    function getMyRole() public view returns (Role) {
        return roles[msg.sender];
    }

    // ─── Dashboard view functions ────────────────────────────
    function getAllBatches() public view returns (string[] memory) {
        return allBatchIds;
    }

    function getBatchesForOwner(address ownerAddress) public view returns (Batch[] memory) {
        uint count = 0;
        for (uint i = 0; i < allBatchIds.length; i++) {
            if (batches[allBatchIds[i]].currentOwner == ownerAddress) {
                count++;
            }
        }
        
        Batch[] memory result = new Batch[](count);
        uint index = 0;
        for (uint i = 0; i < allBatchIds.length; i++) {
            if (batches[allBatchIds[i]].currentOwner == ownerAddress) {
                result[index] = batches[allBatchIds[i]];
                index++;
            }
        }
        return result;
    }

    function getBatchesForCurrentUser() public view returns (Batch[] memory) {
        return getBatchesForOwner(msg.sender);
    }
}