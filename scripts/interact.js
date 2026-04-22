const hre = require("hardhat");

async function main() {
    const contract = await hre.ethers.getContractAt(
        "ForestSupplyChain",
        "0x92a3bde5a2dAd4D1F1069a28Ee6523C506c3bCF6"
    );

    const [owner, harvester] = await hre.ethers.getSigners();

    const depot = "0xEbf637694AF2f67e45E6e44a316703772cA6D6Bb";

    console.log("Owner:", owner.address);
    console.log("Harvester:", harvester.address);
    console.log("Depot:", depot);

    // Owner assigns roles
    await (await contract.assignRole(harvester.address, 1)).wait();
    await (await contract.assignRole(depot, 2)).wait();

    console.log("Roles assigned");

    // Harvester creates batch
    await (await contract.connect(harvester).createBatch(
        "B100",
        "bamboo",
        100,
        "PERMIT-100",
        "23.02,72.57",
        depot
    )).wait();

    console.log("Batch created!");
}

main().catch(console.error);