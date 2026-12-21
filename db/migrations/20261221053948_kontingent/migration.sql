CREATE TABLE `run_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` integer NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`status` text DEFAULT 'offen' NOT NULL,
	`granted` integer DEFAULT 0 NOT NULL,
	`new_limit` integer,
	`month` text,
	`decided_at` text
);
--> statement-breakpoint
CREATE TABLE `run_usage` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` integer NOT NULL,
	`stock_id` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `run_requests_user` ON `run_requests` (`user_id`);--> statement-breakpoint
CREATE INDEX `run_requests_status` ON `run_requests` (`status`);--> statement-breakpoint
CREATE INDEX `run_usage_user_at` ON `run_usage` (`user_id`,`at`);