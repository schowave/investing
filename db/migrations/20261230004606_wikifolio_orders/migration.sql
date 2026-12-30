ALTER TABLE `order_log` ADD `limit_eur` real;--> statement-breakpoint
ALTER TABLE `order_log` ADD `valid_until` text;--> statement-breakpoint
ALTER TABLE `order_log` ADD `broker_order_id` text;--> statement-breakpoint
ALTER TABLE `order_log` ADD `broker_status` text;--> statement-breakpoint
ALTER TABLE `portfolios` ADD `auto_candidates` integer DEFAULT 0 NOT NULL;