const hre = require("hardhat");

async function main() {
  console.log("Deploying contract...");

  const Contract = await hre.ethers.getContractFactory("ForestSupplyChain");
  const contract = await Contract.deploy();

  await contract.waitForDeployment();

  const address = await contract.getAddress();

  console.log("Contract deployed to:", address);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});