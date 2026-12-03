const { expect } = require("chai");
const { ethers } = require("hardhat");
const crypto = require("node:crypto");

describe("TapeDeWebSiteStore & TapeShopCheckout", function () {
  async function deployAll() {
    const [owner, merchant, buyer, attacker] = await ethers.getSigners();
    const Store = await ethers.getContractFactory("TapeDeWebSiteStore");
    const store = await Store.deploy();
    const Checkout = await ethers.getContractFactory("TapeShopCheckout");
    const checkout = await Checkout.deploy();
    return { store, checkout, owner, merchant, buyer, attacker };
  }

  function sha256Bytes32(str) {
    return "0x" + crypto.createHash("sha256").update(Buffer.from(str, "utf8")).digest("hex");
  }

  async function expectCustomError(txPromise, contract, errorName) {
    try {
      const tx = await txPromise;
      if (tx && typeof tx.wait === "function") await tx.wait();
      expect.fail(`Expected custom error ${errorName}, but call succeeded`);
    } catch (err) {
      const data = err?.data ?? err?.error?.data ?? err?.info?.error?.data;
      if (data) {
        const decoded = contract.interface.parseError(data);
        expect(decoded && decoded.name).to.equal(errorName);
        return;
      }
      expect(String(err?.message || err)).to.include(errorName);
    }
  }

  function findEvent(receipt, contract, eventName) {
    for (const log of receipt.logs) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (parsed && parsed.name === eventName) return parsed;
      } catch {
        // Ignore unrelated logs
      }
    }
    return null;
  }

  it("stores DeWEB site files with on-chain SHA-256 verification and supports readRange & removeFile", async function () {
    const { store, merchant } = await deployAll();
    const html = "<!doctype html><html><body><h1>TapeShop Drop</h1></body></html>";
    const bytes = ethers.toUtf8Bytes(html);
    const digest = sha256Bytes32(html);

    const tx = await store
      .connect(merchant)
      .setFile("index.html", "text/html", bytes, digest);
    const receipt = await tx.wait();
    const evt = findEvent(receipt, store, "FileSet");
    expect(evt).to.not.be.null;
    expect(evt.args.container).to.equal(merchant.address);
    expect(evt.args.path).to.equal("index.html");
    expect(evt.args.size).to.equal(BigInt(bytes.length));
    expect(evt.args.sha256Hash).to.equal(digest);

    const info = await store.fileInfo(merchant.address, "index.html");
    expect(info.size).to.equal(BigInt(bytes.length));
    expect(info.sha256Hash).to.equal(digest);
    expect(info.chunkCount).to.equal(1n);

    const full = await store.read(merchant.address, "index.html");
    expect(ethers.toUtf8String(full)).to.equal(html);

    const sliced = await store.readRange(merchant.address, "index.html", 15, 6);
    expect(ethers.toUtf8String(sliced)).to.equal("<html>");

    expect(await store.pathCount(merchant.address)).to.equal(1n);
    expect(await store.paths(merchant.address)).to.deep.equal(["index.html"]);
    expect(await store.getContainers(0, 10)).to.deep.equal([merchant.address]);

    const rmReceipt = await (await store.connect(merchant).removeFile("index.html")).wait();
    expect(findEvent(rmReceipt, store, "FileRemoved")).to.not.be.null;
    expect(await store.pathCount(merchant.address)).to.equal(0n);
  });

  it("rejects SHA-256 mismatch and oversized (>65536 B) DeWEB files", async function () {
    const { store, merchant } = await deployAll();
    const html = "<html><body>tamper check</body></html>";
    const badHash = sha256Bytes32("different");

    await expectCustomError(
      store
        .connect(merchant)
        .setFile("index.html", "text/html", ethers.toUtf8Bytes(html), badHash),
      store,
      "Sha256Mismatch"
    );

    const huge = new Uint8Array(65_537).fill(0x61);
    const hugeHash = "0x" + crypto.createHash("sha256").update(huge).digest("hex");
    await expectCustomError(
      store.connect(merchant).setFile("huge.html", "text/html", huge, hugeHash),
      store,
      "FileTooLarge"
    );
  });

  it("enforces merchant-only BOLA guards and unique slugs", async function () {
    const { checkout, merchant, attacker } = await deployAll();
    await checkout
      .connect(merchant)
      .registerShop("pixel-drop", "Pixel Drop", "pixel-drop.tape", merchant.address);

    await expectCustomError(
      checkout
        .connect(attacker)
        .registerShop("pixel-drop", "Fake Clone", "fake.tape", attacker.address),
      checkout,
      "SlugTaken"
    );

    await expectCustomError(
      checkout
        .connect(attacker)
        .addItem(1, "SKU-1", "Stolen Item", ethers.parseEther("0.1"), ethers.ZeroHash, 5),
      checkout,
      "NotShopMerchant"
    );

    await expectCustomError(
      checkout.connect(attacker).setShopActive(1, false),
      checkout,
      "NotShopMerchant"
    );
  });

  it("splits exact 1.5% protocol fee and 98.5% merchant earnings with pull-payment withdrawal", async function () {
    const { checkout, owner, merchant, buyer } = await deployAll();
    await checkout
      .connect(merchant)
      .registerShop("audio-pack", "Audio Pack", "audio-pack.tape", merchant.address);

    const price = ethers.parseEther("1.0");
    const fulfillment = sha256Bytes32("audio-bundle-v1");
    await checkout
      .connect(merchant)
      .addItem(1, "WAV-01", "8-Bit Synth Pack", price, fulfillment, 2);

    await expectCustomError(
      checkout.connect(buyer).buyItem(1, 1, { value: ethers.parseEther("0.5") }),
      checkout,
      "ExactPaymentRequired"
    );

    const expectedFee = (price * 150n) / 10_000n;
    const expectedNet = price - expectedFee;

    const buyReceipt = await (
      await checkout.connect(buyer).buyItem(1, 1, { value: price })
    ).wait();
    const buyEvt = findEvent(buyReceipt, checkout, "ItemPurchased");
    expect(buyEvt).to.not.be.null;
    expect(buyEvt.args.protocolFeeWei).to.equal(expectedFee);
    expect(buyEvt.args.merchantNetWei).to.equal(expectedNet);

    expect(await checkout.accruedProtocolFees()).to.equal(expectedFee);
    expect(await checkout.merchantBalances(merchant.address)).to.equal(expectedNet);

    const receipts = await checkout.getBuyerReceipts(buyer.address, 0, 10);
    expect(receipts.length).to.equal(1);
    expect(receipts[0].fulfillmentHash).to.equal(fulfillment);

    const wReceipt = await (await checkout.connect(merchant).withdrawEarnings()).wait();
    expect(findEvent(wReceipt, checkout, "EarningsWithdrawn").args.amountWei).to.equal(
      expectedNet
    );
    expect(await checkout.merchantBalances(merchant.address)).to.equal(0n);

    const fReceipt = await (await checkout.connect(owner).withdrawProtocolFees()).wait();
    expect(findEvent(fReceipt, checkout, "ProtocolFeesWithdrawn").args.amountWei).to.equal(
      expectedFee
    );
    expect(await checkout.accruedProtocolFees()).to.equal(0n);
  });

  it("enforces stock limits, paused shops, owner-only fee withdrawal, and pagination caps", async function () {
    const { checkout, store, merchant, buyer, attacker } = await deployAll();
    await checkout
      .connect(merchant)
      .registerShop("limited", "Limited Run", "limited.tape", merchant.address);
    const price = ethers.parseEther("0.05");
    await checkout
      .connect(merchant)
      .addItem(1, "LTD-1", "Founding Ticket", price, ethers.ZeroHash, 1);

    await checkout.connect(buyer).buyItem(1, 1, { value: price });
    await expectCustomError(
      checkout.connect(buyer).buyItem(1, 1, { value: price }),
      checkout,
      "OutOfStock"
    );

    await checkout
      .connect(merchant)
      .addItem(1, "LTD-2", "Open Pass", price, ethers.ZeroHash, 0);
    await checkout.connect(merchant).setShopActive(1, false);
    await expectCustomError(
      checkout.connect(buyer).buyItem(1, 2, { value: price }),
      checkout,
      "ShopPaused"
    );

    await expectCustomError(
      checkout.connect(attacker).withdrawProtocolFees(),
      checkout,
      "NotOwner"
    );

    await expectCustomError(
      checkout.getShops(0, 51),
      checkout,
      "LimitExceeded"
    );
    await expectCustomError(
      store.getContainers(0, 51),
      store,
      "LimitExceeded"
    );
  });
});
