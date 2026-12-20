ALTER TABLE `forward_log` ADD `strategy` text DEFAULT 'rueckflussrendite' NOT NULL;--> statement-breakpoint
ALTER TABLE `forward_ranking` ADD `strategy` text DEFAULT 'rueckflussrendite' NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_forward_log` (
	`strategy` text DEFAULT 'rueckflussrendite' NOT NULL,
	`date` text NOT NULL,
	`arm` text NOT NULL,
	`profile` text NOT NULL,
	`stock_id` text NOT NULL,
	`weight` real NOT NULL,
	`inner_return` real NOT NULL,
	`risk_score` real NOT NULL,
	`price_eur` real NOT NULL,
	`calc_version` integer NOT NULL,
	`strategy_version` text DEFAULT '1.0' NOT NULL,
	CONSTRAINT `forward_log_pk` PRIMARY KEY(`strategy`, `date`, `arm`, `profile`, `stock_id`),
	CONSTRAINT `fk_forward_log_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
--> statement-breakpoint
INSERT INTO `__new_forward_log`(`date`, `arm`, `profile`, `stock_id`, `weight`, `inner_return`, `risk_score`, `price_eur`, `calc_version`, `strategy_version`) SELECT `date`, `arm`, `profile`, `stock_id`, `weight`, `inner_return`, `risk_score`, `price_eur`, `calc_version`, `strategy_version` FROM `forward_log`;--> statement-breakpoint
DROP TABLE `forward_log`;--> statement-breakpoint
ALTER TABLE `__new_forward_log` RENAME TO `forward_log`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_forward_ranking` (
	`strategy` text DEFAULT 'rueckflussrendite' NOT NULL,
	`date` text NOT NULL,
	`arm` text NOT NULL,
	`rank` integer NOT NULL,
	`stock_id` text NOT NULL,
	`inner_return` real NOT NULL,
	`risk_score` real NOT NULL,
	`sector` text NOT NULL,
	`region` text NOT NULL,
	`price_eur` real NOT NULL,
	`calc_version` integer NOT NULL,
	`strategy_version` text NOT NULL,
	CONSTRAINT `forward_ranking_pk` PRIMARY KEY(`strategy`, `date`, `arm`, `stock_id`),
	CONSTRAINT `fk_forward_ranking_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
--> statement-breakpoint
INSERT INTO `__new_forward_ranking`(`date`, `arm`, `rank`, `stock_id`, `inner_return`, `risk_score`, `sector`, `region`, `price_eur`, `calc_version`, `strategy_version`) SELECT `date`, `arm`, `rank`, `stock_id`, `inner_return`, `risk_score`, `sector`, `region`, `price_eur`, `calc_version`, `strategy_version` FROM `forward_ranking`;--> statement-breakpoint
DROP TABLE `forward_ranking`;--> statement-breakpoint
ALTER TABLE `__new_forward_ranking` RENAME TO `forward_ranking`;--> statement-breakpoint
PRAGMA foreign_keys=ON;