ALTER TABLE "users" DROP CONSTRAINT "account_has_login";--> statement-breakpoint
-- Bỏ đăng nhập email + mật khẩu: tài khoản chỉ có mật khẩu (DB thử trên máy) trở lại làm khách, giữ nguyên tiến độ.
UPDATE "users" SET "is_guest" = true, "email" = NULL WHERE "google_sub" IS NULL AND NOT "is_guest";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "password_hash";--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "account_has_login" CHECK ("users"."is_guest" or "users"."google_sub" is not null);
