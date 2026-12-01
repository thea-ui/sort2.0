import { NotificationType, Role } from '@prisma/client';
import { notifyRole } from './notification.service.js';
import type { MarketSaleSummary, MarketStockState } from './market-notification-rules.js';

export type { MarketSaleSummary, MarketStockState } from './market-notification-rules.js';
export {
  isAwaitingMarketApproval,
  isMarketReadyToSell,
  isMarketThresholdReached,
  shouldNotifyApprovalRequired,
  shouldNotifyReadyForSale,
} from './market-notification-rules.js';

function kg(value: number): string {
  return Number(value || 0).toFixed(1);
}

function peso(value: number): string {
  return `\u20B1${Math.round(Number(value) || 0).toLocaleString('en-PH')}`;
}

export async function notifyMarketApprovalRequired(stock: MarketStockState): Promise<void> {
  await notifyRole(Role.ADMIN, {
    type: NotificationType.MARKET_APPROVAL_REQUIRED,
    title: 'Recycle market approval needed',
    message: `${stock.shortName} has ${kg(stock.accumulatedKg)} kg collected (threshold ${kg(stock.thresholdLimitKg)} kg). Review the batch in Collections and approve it for sale.`,
  });
}

export async function notifyMarketReadyForSale(
  stock: MarketStockState,
  approvalReference?: string | null,
): Promise<void> {
  const reference = approvalReference ? ` Reference: ${approvalReference}.` : '';
  await notifyRole(Role.MRF, {
    type: NotificationType.MARKET_READY_FOR_SALE,
    title: 'Recyclable batch ready to sell',
    message: `${stock.shortName} (${kg(stock.accumulatedKg)} kg) was approved for sale.${reference} Open Recycle Market to record the sale.`,
  });
}

export async function notifyMarketSold(sale: MarketSaleSummary): Promise<void> {
  const name = sale.shortName || sale.categoryName;
  await notifyRole(Role.ADMIN, {
    type: NotificationType.MARKET_SOLD,
    title: 'Recyclable batch sold',
    message: `${name} batch sold: ${kg(sale.weightKg)} kg for ${peso(sale.totalRevenue)} to ${sale.buyerName}. Market stock has been updated.`,
  });
}
