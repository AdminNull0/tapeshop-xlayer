export interface ShopProduct {
  sku: string;
  title: string;
  description: string;
  priceOkb: string;
  deliveryNote: string;
}

export interface ShopConfig {
  slug: string;
  title: string;
  tagline: string;
  merchantAddress: string;
  checkoutContract: string;
  chainId: number;
  shopId?: number;
  tapeAlias?: string;
  products: ShopProduct[];
}

export interface ComplianceCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface DeWebAuditResult {
  compliant: boolean;
  sha256: string;
  byteSize: number;
  maxBytes: number;
  chunkCount: number;
  checks: ComplianceCheck[];
  violations: string[];
}

export interface CompiledShopBundle {
  html: string;
  sha256: string;
  byteSize: number;
  audit: DeWebAuditResult;
  manifestJson: string;
}
