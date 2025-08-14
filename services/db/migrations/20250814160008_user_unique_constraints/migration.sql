/*
  Warnings:

  - A unique constraint covering the columns `[email,status,deleted_at]` on the table `users` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "identity"."users_email_status_key";

-- CreateIndex
CREATE UNIQUE INDEX "users_email_status_deleted_at_key" ON "identity"."users"("email", "status", "deleted_at");
