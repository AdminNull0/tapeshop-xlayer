// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title TapeShopCheckout
 * @notice Non-custodial pull-payment checkout & receipt ledger for X Layer DeWEB mini-shops.
 *         Enforces 1.5% (150 bps) protocol fee split, merchant-only BOLA guards, and bounded views.
 */
contract TapeShopCheckout {
    uint256 public constant PROTOCOL_FEE_BPS = 150;
    uint256 public constant BPS_DENOM = 10_000;
    uint256 public constant MAX_PAGE = 50;

    address public immutable owner;
    uint256 private _locked = 1;

    struct Shop {
        uint256 id;
        address merchant;
        address siteContainer;
        string slug;
        string title;
        string tapeAlias;
        bool active;
        uint64 createdAt;
        uint256 totalSalesCount;
        uint256 totalVolumeWei;
    }

    struct ShopItem {
        uint256 id;
        uint256 shopId;
        string sku;
        string title;
        uint256 priceWei;
        bytes32 fulfillmentHash;
        uint32 stock; // 0 = unlimited
        uint32 sold;
        bool active;
    }

    struct Receipt {
        uint256 id;
        uint256 shopId;
        uint256 itemId;
        address buyer;
        address merchant;
        uint256 paidWei;
        uint256 protocolFeeWei;
        uint256 merchantNetWei;
        bytes32 fulfillmentHash;
        uint64 timestamp;
    }

    uint256 public nextShopId = 1;
    uint256 public nextReceiptId = 1;
    uint256 public accruedProtocolFees;

    mapping(uint256 => Shop) private _shops;
    mapping(bytes32 => uint256) public slugToShopId;
    mapping(uint256 => uint256) public shopItemCount;
    mapping(uint256 => mapping(uint256 => ShopItem)) private _items;

    mapping(address => uint256) public merchantBalances;
    mapping(uint256 => Receipt) private _receipts;
    mapping(address => uint256[]) private _buyerReceiptIds;

    event ShopRegistered(
        uint256 indexed shopId,
        address indexed merchant,
        address indexed siteContainer,
        string slug,
        string tapeAlias
    );
    event ShopStatusUpdated(uint256 indexed shopId, bool active);
    event ItemAdded(
        uint256 indexed shopId,
        uint256 indexed itemId,
        string sku,
        uint256 priceWei,
        uint32 stock
    );
    event ItemStatusUpdated(
        uint256 indexed shopId,
        uint256 indexed itemId,
        bool active
    );
    event ItemPurchased(
        uint256 indexed receiptId,
        uint256 indexed shopId,
        uint256 indexed itemId,
        address buyer,
        uint256 paidWei,
        uint256 protocolFeeWei,
        uint256 merchantNetWei
    );
    event EarningsWithdrawn(address indexed merchant, uint256 amountWei);
    event ProtocolFeesWithdrawn(address indexed recipient, uint256 amountWei);

    error Reentrancy();
    error NotOwner();
    error NotShopMerchant();
    error InvalidInput();
    error SlugTaken();
    error ShopNotFound();
    error ShopPaused();
    error ItemNotFound();
    error ItemPaused();
    error OutOfStock();
    error ExactPaymentRequired(uint256 expectedWei, uint256 sentWei);
    error NothingToWithdraw();
    error TransferFailed();
    error LimitExceeded(uint256 maxPage);

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor() {
        owner = msg.sender;
    }

    function registerShop(
        string calldata slug,
        string calldata title,
        string calldata tapeAlias,
        address siteContainer
    ) external returns (uint256 shopId) {
        bytes memory sb = bytes(slug);
        if (sb.length < 2 || sb.length > 32 || bytes(title).length == 0 || bytes(title).length > 64) {
            revert InvalidInput();
        }
        if (siteContainer == address(0)) revert InvalidInput();

        bytes32 slugHash = keccak256(sb);
        if (slugToShopId[slugHash] != 0) revert SlugTaken();

        shopId = nextShopId++;
        slugToShopId[slugHash] = shopId;
        _shops[shopId] = Shop({
            id: shopId,
            merchant: msg.sender,
            siteContainer: siteContainer,
            slug: slug,
            title: title,
            tapeAlias: tapeAlias,
            active: true,
            createdAt: uint64(block.timestamp),
            totalSalesCount: 0,
            totalVolumeWei: 0
        });

        emit ShopRegistered(shopId, msg.sender, siteContainer, slug, tapeAlias);
    }

    function setShopActive(uint256 shopId, bool active) external {
        Shop storage s = _shops[shopId];
        if (s.id == 0) revert ShopNotFound();
        if (s.merchant != msg.sender) revert NotShopMerchant();
        s.active = active;
        emit ShopStatusUpdated(shopId, active);
    }

    function addItem(
        uint256 shopId,
        string calldata sku,
        string calldata title,
        uint256 priceWei,
        bytes32 fulfillmentHash,
        uint32 stock
    ) external returns (uint256 itemId) {
        Shop storage s = _shops[shopId];
        if (s.id == 0) revert ShopNotFound();
        if (s.merchant != msg.sender) revert NotShopMerchant();
        if (bytes(sku).length == 0 || bytes(title).length == 0 || priceWei == 0) {
            revert InvalidInput();
        }

        itemId = ++shopItemCount[shopId];
        _items[shopId][itemId] = ShopItem({
            id: itemId,
            shopId: shopId,
            sku: sku,
            title: title,
            priceWei: priceWei,
            fulfillmentHash: fulfillmentHash,
            stock: stock,
            sold: 0,
            active: true
        });

        emit ItemAdded(shopId, itemId, sku, priceWei, stock);
    }

    function setItemActive(
        uint256 shopId,
        uint256 itemId,
        bool active
    ) external {
        Shop storage s = _shops[shopId];
        if (s.id == 0) revert ShopNotFound();
        if (s.merchant != msg.sender) revert NotShopMerchant();
        ShopItem storage it = _items[shopId][itemId];
        if (it.id == 0) revert ItemNotFound();
        it.active = active;
        emit ItemStatusUpdated(shopId, itemId, active);
    }

    function buyItem(
        uint256 shopId,
        uint256 itemId
    ) external payable nonReentrant returns (uint256 receiptId) {
        Shop storage s = _shops[shopId];
        if (s.id == 0) revert ShopNotFound();
        if (!s.active) revert ShopPaused();

        ShopItem storage it = _items[shopId][itemId];
        if (it.id == 0) revert ItemNotFound();
        if (!it.active) revert ItemPaused();
        if (msg.value != it.priceWei) {
            revert ExactPaymentRequired(it.priceWei, msg.value);
        }
        if (it.stock > 0 && it.sold >= it.stock) {
            revert OutOfStock();
        }

        it.sold += 1;
        s.totalSalesCount += 1;
        s.totalVolumeWei += msg.value;

        uint256 feeWei = (msg.value * PROTOCOL_FEE_BPS) / BPS_DENOM;
        uint256 merchantWei = msg.value - feeWei;
        accruedProtocolFees += feeWei;
        merchantBalances[s.merchant] += merchantWei;

        receiptId = nextReceiptId++;
        _receipts[receiptId] = Receipt({
            id: receiptId,
            shopId: shopId,
            itemId: itemId,
            buyer: msg.sender,
            merchant: s.merchant,
            paidWei: msg.value,
            protocolFeeWei: feeWei,
            merchantNetWei: merchantWei,
            fulfillmentHash: it.fulfillmentHash,
            timestamp: uint64(block.timestamp)
        });
        _buyerReceiptIds[msg.sender].push(receiptId);

        emit ItemPurchased(
            receiptId,
            shopId,
            itemId,
            msg.sender,
            msg.value,
            feeWei,
            merchantWei
        );
    }

    function withdrawEarnings() external nonReentrant {
        uint256 amount = merchantBalances[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        merchantBalances[msg.sender] = 0;

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit EarningsWithdrawn(msg.sender, amount);
    }

    function withdrawProtocolFees() external nonReentrant {
        if (msg.sender != owner) revert NotOwner();
        uint256 amount = accruedProtocolFees;
        if (amount == 0) revert NothingToWithdraw();
        accruedProtocolFees = 0;

        (bool ok, ) = payable(owner).call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit ProtocolFeesWithdrawn(owner, amount);
    }

    function getShop(uint256 shopId) external view returns (Shop memory) {
        return _shops[shopId];
    }

    function getItem(
        uint256 shopId,
        uint256 itemId
    ) external view returns (ShopItem memory) {
        return _items[shopId][itemId];
    }

    function getShops(
        uint256 offset,
        uint256 limit
    ) external view returns (Shop[] memory) {
        if (limit > MAX_PAGE) revert LimitExceeded(MAX_PAGE);
        uint256 total = nextShopId - 1;
        if (offset >= total || limit == 0) return new Shop[](0);
        uint256 end = offset + limit;
        if (end > total) end = total;
        Shop[] memory out = new Shop[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            out[i - offset] = _shops[i + 1];
        }
        return out;
    }

    function getShopItems(
        uint256 shopId,
        uint256 offset,
        uint256 limit
    ) external view returns (ShopItem[] memory) {
        if (limit > MAX_PAGE) revert LimitExceeded(MAX_PAGE);
        uint256 total = shopItemCount[shopId];
        if (offset >= total || limit == 0) return new ShopItem[](0);
        uint256 end = offset + limit;
        if (end > total) end = total;
        ShopItem[] memory out = new ShopItem[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            out[i - offset] = _items[shopId][i + 1];
        }
        return out;
    }

    function getBuyerReceiptCount(address buyer) external view returns (uint256) {
        return _buyerReceiptIds[buyer].length;
    }

    function getBuyerReceipts(
        address buyer,
        uint256 offset,
        uint256 limit
    ) external view returns (Receipt[] memory) {
        if (limit > MAX_PAGE) revert LimitExceeded(MAX_PAGE);
        uint256[] storage ids = _buyerReceiptIds[buyer];
        if (offset >= ids.length || limit == 0) return new Receipt[](0);
        uint256 end = offset + limit;
        if (end > ids.length) end = ids.length;
        Receipt[] memory out = new Receipt[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            out[i - offset] = _receipts[ids[i]];
        }
        return out;
    }
}
