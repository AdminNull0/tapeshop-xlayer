import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, "..", ".env");

let existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const match = existing.match(/^DEPLOYER_PRIVATE_KEY=(0x[0-9a-fA-F]{64})\s*$/m);

if (match) {
  const account = privateKeyToAccount(match[1]);
  console.log("Existing X Layer Testnet (1952) deployer:", account.address);
} else {
  const pk = generatePrivateKey();
  const account = privateKeyToAccount(pk);
  const nextLines = existing
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith("DEPLOYER_PRIVATE_KEY=") && !l.startsWith("XLAYER_TESTNET_RPC="));
  nextLines.push("XLAYER_TESTNET_RPC=https://testrpc.xlayer.tech");
  nextLines.push(`DEPLOYER_PRIVATE_KEY=${pk}`);
  fs.writeFileSync(envPath, nextLines.join("\n") + "\n", "utf8");
  console.log("Generated fresh X Layer Testnet (1952) deployer:", account.address);
  console.log("Saved privately to contracts/.env (gitignored). Fund with ~0.05 Testnet OKB at https://www.okx.com/xlayer/faucet");
}
