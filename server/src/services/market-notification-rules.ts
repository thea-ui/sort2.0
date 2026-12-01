export interface MarketStockState {
  categoryCode: string;
  categoryName: string;
  shortName: string;
  thresholdLimitKg: number;
  accumulatedKg: number;
  isApprovedForSale: boolean;
}

export interface MarketSaleSummary {
  categoryName: string;
  shortName?: string;
  weightKg: number;
  totalRevenue: number;
  buyerName: string;
}

export function isMarketThresholdReached(
  stock: Pick<MarketStockState, 'accumulatedKg' | 'thresholdLimitKg'>,
): boolean {
  if (stock.accumulatedKg <= 0) return false;
  if (stock.thresholdLimitKg <= 0) return true;
  return stock.accumulatedKg >= stock.thresholdLimitKg;
}

export function isAwaitingMarketApproval(
  stock: Pick<MarketStockState, 'accumulatedKg' | 'thresholdLimitKg' | 'isApprovedForSale'>,
): boolean {
  return isMarketThresholdReached(stock) && !stock.isApprovedForSale;
}

export function isMarketReadyToSell(
  stock: Pick<MarketStockState, 'accumulatedKg' | 'thresholdLimitKg' | 'isApprovedForSale'>,
): boolean {
  return isMarketThresholdReached(stock) && stock.isApprovedForSale;
}

/** True only on the update that first pushes a batch into the approval queue. */
export function shouldNotifyApprovalRequired(before: MarketStockState, after: MarketStockState): boolean {
  return !isAwaitingMarketApproval(before) && isAwaitingMarketApproval(after);
}

/** True only when a batch becomes (or is re-approved as) ready to sell. */
export function shouldNotifyReadyForSale(before: MarketStockState, after: MarketStockState): boolean {
  return !isMarketReadyToSell(before) && isMarketReadyToSell(after);
}
