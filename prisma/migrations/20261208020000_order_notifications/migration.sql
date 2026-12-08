-- AlterTable
ALTER TABLE "order" ADD COLUMN     "abandonedEmailSentAt" TIMESTAMP(3),
ADD COLUMN     "paidEmailSentAt" TIMESTAMP(3);

-- Orders paid before this email existed must not get it now.
UPDATE "order" SET "paidEmailSentAt" = COALESCE("paidAt", CURRENT_TIMESTAMP) WHERE "status" = 'PAID';
