-- Add the financing company to sales and backfill existing installment sales
-- from the frequency that was stored previously.
ALTER TABLE "Sale" ADD COLUMN "creditor" TEXT;

UPDATE "Sale"
SET "creditor" = CASE "frequency"
  WHEN 'weekly' THEN 'PAYJOY'
  WHEN 'biweekly' THEN 'KRECE'
  ELSE 'EFECTIBANK'
END
WHERE "type" = 'installments';
