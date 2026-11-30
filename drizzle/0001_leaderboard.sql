-- Bảng xếp hạng: tên hiện (3–24 ký tự, không trùng), ẩn khỏi bảng, cờ cá đáng ngờ, chỉ mục cho truy vấn xếp hạng.
ALTER TABLE "users" DROP CONSTRAINT "display_name_length";--> statement-breakpoint
ALTER TABLE "catches" ADD COLUMN "seat_id" text;--> statement-breakpoint
ALTER TABLE "catches" ADD COLUMN "suspect" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "name_key" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "hide_from_boards" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "catches_board_species" ON "catches" USING btree ("species_id","weight_g" DESC NULLS LAST) WHERE "catches"."suspect" is null;--> statement-breakpoint
CREATE INDEX "catches_board_time" ON "catches" USING btree ("caught_at") WHERE "catches"."suspect" is null;--> statement-breakpoint
CREATE INDEX "catches_board_location" ON "catches" USING btree ("location_id","caught_at") WHERE "catches"."suspect" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "users_name_key" ON "users" USING btree ("name_key");--> statement-breakpoint
-- tên cũ ngắn hơn 3 ký tự (chưa có giao diện đặt tên nên thực tế không có) thì bỏ, lần mở game sau được tên tự động
UPDATE "users" SET "display_name" = NULL WHERE char_length("display_name") < 3;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "display_name_length" CHECK ("users"."display_name" is null or char_length("users"."display_name") between 3 and 24);