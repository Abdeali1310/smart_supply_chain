/**
 * deployAndSetup.js — ONE COMMAND does everything:
 * 1. Deploy new contract
 * 2. Assign all roles (Harvester, Depot, Trader, Processor, Wholesaler, Exporter)
 * 3. Create a test batch (B200) 
 * 4. Print new contract address for backend .env update
 *
 * Usage: npx hardhat run scripts/deployAndSetup.js --network sepolia
 */

const hre = require("hardhat");

const ROLES = {
  NONE: 0,
  HARVESTER: 1,
  DEPOT: 2,
  TRADER: 3,
  PROCESSOR: 4,
  WHOLESALER: 5,
  EXPORTER: 6,
  AUTHORITY: 7
};

async function main() {
  const signers = await hre.ethers.getSigners();
  const [owner, harvester, depot, trader, processor, wholesaler, exporter] = signers;

  console.log("\n════════════════════════════════════════════");
  console.log("  ForestChain — Deploy + Setup (All-in-One)");
  console.log("════════════════════════════════════════════\n");

  // ─── Step 1: Deploy ─────────────────────────────────────
  console.log("🔨 Step 1: Deploying contract...");
  const Contract = await hre.ethers.getContractFactory("ForestSupplyChain");
  const contract = await Contract.deploy();
  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();
  console.log(`✅ Contract deployed to: ${contractAddress}\n`);

  // ─── Step 2: Assign Roles ──────────────────────────────
  console.log("👤 Step 2: Assigning roles...");

  const assignments = [
    { signer: harvester, role: ROLES.HARVESTER, name: "HARVESTER" },
    { signer: depot, role: ROLES.DEPOT, name: "DEPOT" },
    { signer: trader, role: ROLES.TRADER, name: "TRADER" },
    { signer: processor, role: ROLES.PROCESSOR, name: "PROCESSOR" },
    { signer: wholesaler, role: ROLES.WHOLESALER, name: "WHOLESALER" },
    { signer: exporter, role: ROLES.EXPORTER, name: "EXPORTER" },
  ];

  for (const { signer, role, name } of assignments) {
    const tx = await contract.assignRole(signer.address, role);
    await tx.wait();
    console.log(`  ✅ ${name}: ${signer.address}`);
  }
  console.log("");

  // ─── Step 3: Create test batch ─────────────────────────
  console.log("📦 Step 3: Creating test batch B200...");
  const txCreate = await contract.connect(harvester).createBatch(
    "B200",
    "bamboo",
    100,
    "PERMIT-200",
    "23.02,72.57",
    depot.address
  );
  await txCreate.wait();
  console.log("  ✅ Batch B200 created (bamboo, 100kg, owned by DEPOT)\n");

  // ─── Summary ───────────────────────────────────────────
  console.log("════════════════════════════════════════════");
  console.log("  ✅ ALL DONE! Update your backend .env:");
  console.log("════════════════════════════════════════════");
  console.log(`\n  CONTRACT_ADDRESS=${contractAddress}\n`);
  console.log("  Wallet Addresses:");
  console.log(`    Owner/Authority: ${owner.address}`);
  console.log(`    Harvester:       ${harvester.address}`);
  console.log(`    Depot:           ${depot.address}`);
  console.log(`    Trader:          ${trader.address}`);
  console.log(`    Processor:       ${processor.address}`);
  console.log(`    Wholesaler:      ${wholesaler.address}`);
  console.log(`    Exporter:        ${exporter.address}`);
  console.log("\n════════════════════════════════════════════\n");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
