const hre = require("hardhat");

async function main() {
    // NEW CONTRACT ADDRESS
    const contract = await hre.ethers.getContractAt(
        "ForestSupplyChain",
        "0x3C4638AB1E1670038e5D81F24404ADe34B25c23d"
    );

    // Get signers from Hardhat (we have 5 accounts)
    const signers = await hre.ethers.getSigners();
    const owner = signers[0];
    const harvester = signers[1];
    const depot = signers[2];
    const trader = signers[3];
    const processor = signers[4];
    
    console.log("Owner:", owner.address);
    console.log("Harvester:", harvester.address);
    console.log("Depot:", depot.address);
    console.log("Trader:", trader.address);
    console.log("Processor:", processor.address);

    // Owner assigns roles (skipping WHOLESALER & EXPORTER for now - can add later)
    console.log("\nAssigning roles...");
    await (await contract.assignRole(harvester.address, 1)).wait(); // HARVESTER
    await (await contract.assignRole(depot.address, 2)).wait(); // DEPOT
    await (await contract.assignRole(trader.address, 3)).wait(); // TRADER
    await (await contract.assignRole(processor.address, 4)).wait(); // PROCESSOR
    // Can add WHOLESALER & EXPORTER roles using other addresses later

    console.log("Roles assigned!");

    // Harvester creates batch
    console.log("\nCreating test batch...");
    await (await contract.connect(harvester).createBatch(
        "B100",
        "bamboo",
        100,
        "PERMIT-100",
        "23.02,72.57",
        depot.address
    )).wait();

    console.log("Batch created successfully!");
    console.log("\n✅ View on Etherscan: https://sepolia.etherscan.io/address/0x3C4638AB1E1670038e5D81F24404ADe34B25c23d");
}

main().catch(console.error);