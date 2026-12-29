CREATE TABLE `order_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`portfolio_id` integer NOT NULL,
	`stock_id` text NOT NULL,
	`at` text NOT NULL,
	`action` text NOT NULL,
	`status` text NOT NULL,
	`proposed_eur` real NOT NULL,
	`shares` real,
	`price_eur` real,
	`fee_eur` real,
	`note` text DEFAULT '' NOT NULL,
	`metric` real,
	`rank` integer,
	`strategy` text NOT NULL,
	`strategy_version` text NOT NULL,
	`undo` text,
	CONSTRAINT `fk_order_log_portfolio_id_portfolios_id_fk` FOREIGN KEY (`portfolio_id`) REFERENCES `portfolios`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_order_log_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
--> statement-breakpoint
CREATE TABLE `stock_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` integer NOT NULL,
	`query` text NOT NULL,
	`created_at` text NOT NULL,
	`status` text DEFAULT 'offen' NOT NULL,
	`decided_at` text
);
--> statement-breakpoint
ALTER TABLE `portfolios` ADD `confirmed_at` text;--> statement-breakpoint
CREATE INDEX `order_log_portfolio` ON `order_log` (`portfolio_id`,`stock_id`);--> statement-breakpoint
CREATE INDEX `stock_requests_user` ON `stock_requests` (`user_id`);--> statement-breakpoint
CREATE INDEX `stock_requests_status` ON `stock_requests` (`status`);