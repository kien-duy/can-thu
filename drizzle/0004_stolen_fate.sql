ALTER TABLE "catches" DROP CONSTRAINT "catch_fate";--> statement-breakpoint
ALTER TABLE "catches" ADD CONSTRAINT "catch_fate" CHECK ("catches"."fate" in ('kept','released','sold','stolen'));