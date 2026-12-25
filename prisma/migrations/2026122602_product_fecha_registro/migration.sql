-- Registration date shown in Admin -> Celulares; backfill existing products.
ALTER TABLE "Product" ADD COLUMN "fechaRegistro" DATE;

UPDATE "Product"
SET "fechaRegistro" = "createdAt"::date
WHERE "fechaRegistro" IS NULL;

ALTER TABLE "Product" ALTER COLUMN "fechaRegistro" SET NOT NULL;

ALTER TABLE "Product" ALTER COLUMN "fechaRegistro" SET DEFAULT CURRENT_DATE;
