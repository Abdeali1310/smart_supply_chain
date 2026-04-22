const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ForestSupplyChain", function () {
  let contract, owner, harvester, depot, trader, processor;

  beforeEach(async function () {
    [owner, harvester, depot, trader, processor] = await ethers.getSigners();

    const Contract = await ethers.getContractFactory("ForestSupplyChain");
    contract = await Contract.deploy();

    // Assign roles
    await contract.assignRole(harvester.address, 1); // HARVESTER
    await contract.assignRole(depot.address, 2);     // DEPOT
    await contract.assignRole(trader.address, 3);    // TRADER
    await contract.assignRole(processor.address, 4); // PROCESSOR
  });

  it("Harvester can create a batch and ownership goes to depot", async function () {
    await contract.connect(harvester).createBatch(
      "B001", "bamboo", 100, "PERMIT-001", "23.02,72.57", depot.address
    );

    const batch = await contract.getBatch("B001");
    expect(batch.product).to.equal("bamboo");
    expect(batch.currentOwner).to.equal(depot.address); // owner is depot now
    expect(batch.permitId).to.equal("PERMIT-001");
  });

  it("Depot can send batch to trader", async function () {
    await contract.connect(harvester).createBatch(
      "B002", "timber", 200, "PERMIT-002", "23.02,72.57", depot.address
    );

    await contract.connect(depot).sendToTrader("B002", trader.address, 195);

    const batch = await contract.getBatch("B002");
    expect(batch.currentOwner).to.equal(trader.address);
    expect(batch.quantity).to.equal(195);
  });

  it("Flags anomaly when quantity drops more than 5%", async function () {
    await contract.connect(harvester).createBatch(
      "B003", "herbs", 100, "PERMIT-003", "23.02,72.57", depot.address
    );

    await contract.connect(depot).sendToTrader("B003", trader.address, 80); // 20% loss

    const history = await contract.getBatchHistory("B003");
    expect(history[1].fromStage).to.include("ANOMALY");
  });

  it("Unauthorized user cannot create batch", async function () {
    await expect(
      contract.connect(trader).createBatch(
        "B004", "bamboo", 50, "PERMIT-004", "23.02,72.57", depot.address
      )
    ).to.be.revertedWith("Unauthorized role");
  });

  it("Full chain: harvest → depot → trader → processor", async function () {
    await contract.connect(harvester).createBatch(
      "B005", "tendu", 500, "PERMIT-005", "22.30,71.20", depot.address
    );
    await contract.connect(depot).sendToTrader("B005", trader.address, 490);
    await contract.connect(trader).sendToProcessor("B005", processor.address, 485);

    const history = await contract.getBatchHistory("B005");
    expect(history.length).to.equal(3); // 3 records in chain

    const batch = await contract.getBatch("B005");
    expect(batch.stage).to.equal(3); // processor stage
  });
});