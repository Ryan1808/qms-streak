// Deploy QMSStreak to QMS Testnet (chain 19480) from the local deployer wallet.
// The private key is read from secret/deployer.json and is never printed.
// If the deployer has no QMS yet, exits with "waiting for faucet" and deploys nothing.
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const RPC = "https://rpc.testnet.qms.finance";
const CHAIN_ID = 19480n;
const OWNER = "0x29431B4FAeE63881B4eaB6663D35585dEa20C8C6";
const EXPLORER = "https://testnet.qmsscan.io";
const root = path.join(__dirname, "..");

async function main() {
  const provider = new ethers.JsonRpcProvider(RPC, undefined, { staticNetwork: true });
  const net = await provider.getNetwork();
  if (net.chainId !== CHAIN_ID) throw new Error(`wrong chain ${net.chainId}`);

  const secret = JSON.parse(fs.readFileSync(path.join(root, "secret/deployer.json"), "utf8"));
  const wallet = new ethers.Wallet(secret.privateKey, provider);
  const bal = await provider.getBalance(wallet.address);
  console.log(`deployer ${wallet.address} balance ${ethers.formatEther(bal)} QMS`);

  const art = JSON.parse(fs.readFileSync(path.join(root, "artifacts/contracts/QMSStreak.sol/QMSStreak.json"), "utf8"));
  const factory = new ethers.ContractFactory(art.abi, art.bytecode, wallet);
  const deployTx = await factory.getDeployTransaction(OWNER);
  let gas;
  try { gas = await provider.estimateGas({ ...deployTx, from: wallet.address }); } catch { gas = 1_200_000n; }
  const fee = await provider.getFeeData();
  const price = fee.maxFeePerGas ?? fee.gasPrice ?? 0n;
  const need = (gas * price * 12n) / 10n;
  console.log(`estimated gas ${gas}, need ~${ethers.formatEther(need)} QMS`);

  if (bal === 0n || bal < need) {
    console.log("WAITING FOR FAUCET: deployer balance too low, nothing deployed.");
    process.exitCode = 2;
    return;
  }
  if (process.argv.includes("--dry")) { console.log("dry run: would deploy now"); return; }

  const contract = await factory.deploy(OWNER);
  const tx = contract.deploymentTransaction();
  console.log(`deploy tx ${tx.hash}`);
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  const rc = await tx.wait();
  console.log(`QMSStreak deployed at ${address} (block ${rc.blockNumber})`);

  const dep = { network: "QMS Testnet", chainId: 19480, address, owner: OWNER, deployer: wallet.address,
    txHash: tx.hash, block: rc.blockNumber, deployedAt: new Date().toISOString(),
    explorer: `${EXPLORER}/address/${address}` };
  fs.mkdirSync(path.join(root, "deployments"), { recursive: true });
  fs.writeFileSync(path.join(root, "deployments/qmsTestnet.json"), JSON.stringify(dep, null, 2) + "\n");
  const cfgPath = path.join(root, "docs/config.js");
  const cfg = fs.readFileSync(cfgPath, "utf8").replace(/contractAddress:\s*"[^"]*"/, `contractAddress: "${address}"`)
    .replace(/deployBlock:\s*\d+/, `deployBlock: ${rc.blockNumber}`);
  fs.writeFileSync(cfgPath, cfg);
  console.log("updated docs/config.js and deployments/qmsTestnet.json");
}
main().catch((e) => { console.error(String(e.shortMessage || e.message || e)); process.exit(1); });
