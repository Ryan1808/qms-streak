// Verify QMSStreak source on Blockscout (testnet.qmsscan.io) via standard JSON input.
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const EXPLORER = "https://testnet.qmsscan.io";

async function main() {
  const dep = JSON.parse(fs.readFileSync(path.join(root, "deployments/qmsTestnet.json"), "utf8"));
  const dbgDir = path.join(root, "artifacts/build-info");
  const bi = JSON.parse(fs.readFileSync(path.join(dbgDir, fs.readdirSync(dbgDir)[0]), "utf8"));
  const form = new FormData();
  form.append("compiler_version", "v" + bi.solcLongVersion);
  form.append("contract_name", "contracts/QMSStreak.sol:QMSStreak");
  form.append("autodetect_constructor_args", "true");
  form.append("license_type", "mit");
  form.append("files[0]", new Blob([JSON.stringify(bi.input)], { type: "application/json" }), "input.json");
  const r = await fetch(`${EXPLORER}/api/v2/smart-contracts/${dep.address}/verification/via/standard-input`, { method: "POST", body: form });
  console.log(r.status, await r.text());
}
main().catch((e) => { console.error(e); process.exit(1); });
