-- Admin emails: campaigns written on /admin/email, one delivery row per
-- recipient, and an opt-out flag on users. Additive only.

-- CreateEnum
CREATE TYPE "CampaignAudience" AS ENUM ('ALL', 'VERIFIED', 'BUYERS', 'BALANCE_DUE', 'NON_BUYERS');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "marketingEmails" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "email_campaign" (
    "id" TEXT NOT NULL,
    "audience" "CampaignAudience" NOT NULL,
    "subject" TEXT NOT NULL,
    "eyebrow" TEXT,
    "heading" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "buttonText" TEXT,
    "buttonUrl" TEXT,
    "sentById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_delivery" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_delivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_campaign_createdAt_idx" ON "email_campaign"("createdAt");

-- CreateIndex
CREATE INDEX "email_delivery_campaignId_status_idx" ON "email_delivery"("campaignId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "email_delivery_campaignId_userId_key" ON "email_delivery"("campaignId", "userId");

-- AddForeignKey
ALTER TABLE "email_campaign" ADD CONSTRAINT "email_campaign_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_delivery" ADD CONSTRAINT "email_delivery_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "email_campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_delivery" ADD CONSTRAINT "email_delivery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
