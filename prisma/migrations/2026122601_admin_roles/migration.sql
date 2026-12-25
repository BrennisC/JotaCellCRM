-- Roles for the admin panel: existing accounts keep full access.
CREATE TYPE "AdminRole" AS ENUM ('ADMIN', 'SELLER');

ALTER TABLE "Admin"
ADD COLUMN "role" "AdminRole" NOT NULL DEFAULT 'ADMIN';
