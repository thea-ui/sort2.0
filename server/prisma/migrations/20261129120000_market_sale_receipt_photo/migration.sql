-- Optional proof-of-payment photo (GCash screenshot, handwritten receipt, ...)
-- attached by the MRF when a vendor batch is sold.
ALTER TABLE "recycle_sale_transactions" ADD COLUMN "receipt_photo_path" TEXT;
