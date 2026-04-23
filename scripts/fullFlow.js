const { ethers } = require("hardhat");

async function main() {
    const contract = await ethers.getContractAt(
        "ForestSupplyChain",
        "0x92a3bde5a2dAd4D1F1069a28Ee6523C506c3bCF6"
    );

    const [owner, harvester, depot, trader, processor] = await ethers.getSigners();

    console.log("Owner:", owner.address);
    console.log("Harvester:", harvester.address);
    console.log("Depot:", depot.address);
    console.log("Trader:", trader.address);
    console.log("Processor:", processor.address);

    const batchId = "B101"; // 🔥 NEW ID

    // =========================
    // STEP 1 — Assign roles
    // =========================
    console.log("\nAssigning roles...");

    await (await contract.assignRole(harvester.address, 1)).wait();
    await (await contract.assignRole(depot.address, 2)).wait();
    await (await contract.assignRole(trader.address, 3)).wait();
    await (await contract.assignRole(processor.address, 4)).wait();

    console.log("Roles assigned");

    // =========================
    // STEP 2 — Create batch
    // =========================
    console.log("\nCreating batch...");

    await (await contract.connect(harvester).createBatch(
        batchId,
        "bamboo",
        100,
        "PERMIT-101",
        "23.02,72.57",
        depot.address
    )).wait();

    console.log("Batch created");

    // =========================
    // STEP 3 — Depot → Trader
    // =========================
    console.log("\nDepot → Trader...");

    await (await contract.connect(depot).sendToTrader(
        batchId,
        trader.address,
        95
    )).wait();

    console.log("Sent to trader");

    // =========================
    // STEP 4 — Trader → Processor
    // =========================
    console.log("\nTrader → Processor...");

    await (await contract.connect(trader).sendToProcessor(
        batchId,
        processor.address,
        90
    )).wait();

    console.log("Sent to processor");

    // =========================
    // STEP 5 — Fetch final state
    // =========================
    console.log("\nFetching batch...");

    const batch = await contract.getBatch(batchId);
    console.log("Batch:", batch);

    const history = await contract.getBatchHistory(batchId);
    console.log("History:", history);
}

main().catch(console.error);