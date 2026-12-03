-- Admin redesign: shipping details and private notes on orders, icon and display order on categories.
ALTER TABLE "Order" ADD COLUMN "trackingNumber" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Order" ADD COLUMN "adminNote" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Order" ADD COLUMN "shippedAt" TIMESTAMP(3);
ALTER TABLE "Category" ADD COLUMN "icon" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Category" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;
