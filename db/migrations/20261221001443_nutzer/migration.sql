CREATE TABLE `user_views` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` integer NOT NULL,
	`viewer_id` integer NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`email` text UNIQUE,
	`name` text NOT NULL,
	`created_at` text NOT NULL,
	`last_seen_at` text
);
--> statement-breakpoint
INSERT INTO `users` (`id`, `email`, `name`, `created_at`) VALUES (1, NULL, 'Erster Nutzer', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
ALTER TABLE `portfolios` ADD `user_id` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_comdirect_depots` (
	`user_id` integer DEFAULT 1 NOT NULL,
	`depot_id` text NOT NULL,
	`display_id` text NOT NULL,
	`seen_at` text NOT NULL,
	CONSTRAINT `comdirect_depots_pk` PRIMARY KEY(`user_id`, `depot_id`)
);
--> statement-breakpoint
INSERT INTO `__new_comdirect_depots`(`depot_id`, `display_id`, `seen_at`) SELECT `depot_id`, `display_id`, `seen_at` FROM `comdirect_depots`;--> statement-breakpoint
DROP TABLE `comdirect_depots`;--> statement-breakpoint
ALTER TABLE `__new_comdirect_depots` RENAME TO `comdirect_depots`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_watchlist` (
	`user_id` integer DEFAULT 1 NOT NULL,
	`strategy_id` text NOT NULL,
	`stock_id` text NOT NULL,
	CONSTRAINT `watchlist_pk` PRIMARY KEY(`user_id`, `strategy_id`, `stock_id`),
	CONSTRAINT `fk_watchlist_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
--> statement-breakpoint
INSERT INTO `__new_watchlist`(`strategy_id`, `stock_id`) SELECT `strategy_id`, `stock_id` FROM `watchlist`;--> statement-breakpoint
DROP TABLE `watchlist`;--> statement-breakpoint
ALTER TABLE `__new_watchlist` RENAME TO `watchlist`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `watchlist_stock` ON `watchlist` (`stock_id`);--> statement-breakpoint
CREATE INDEX `user_views_user` ON `user_views` (`user_id`);