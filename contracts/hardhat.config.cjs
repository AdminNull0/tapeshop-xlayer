require("dotenv").config();
require("@nomicfoundation/hardhat-ethers");

const XLAYER_TESTNET_RPC =
  process.env.XLAYER_TESTNET_RPC || "https://testrpc.xlayer.tech";
const DEPLOYER_PRIVATE_KEY = process.env.DEPLOYER_PRIVATE_KEY || "";

/** @type {import('hardhat/config').HardhatUserConfig} */
module.exports = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
      evmVersion: "paris",
    },
  },
  networks: {
    hardhat: {
      chainId: 31337,
    },
    xlayerTestnet: {
      url: XLAYER_TESTNET_RPC,
      chainId: 1952,
      accounts: DEPLOYER_PRIVATE_KEY ? [DEPLOYER_PRIVATE_KEY] : [],
    },
  },
};
