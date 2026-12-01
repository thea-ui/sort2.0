-- Add recycle market lifecycle notification types.
ALTER TYPE "NotificationType" ADD VALUE 'MARKET_APPROVAL_REQUIRED';
ALTER TYPE "NotificationType" ADD VALUE 'MARKET_READY_FOR_SALE';
ALTER TYPE "NotificationType" ADD VALUE 'MARKET_SOLD';
