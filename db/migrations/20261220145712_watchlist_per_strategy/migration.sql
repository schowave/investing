CREATE TABLE `watchlist` (
	`strategy_id` text NOT NULL,
	`stock_id` text NOT NULL,
	CONSTRAINT `watchlist_pk` PRIMARY KEY(`strategy_id`, `stock_id`),
	CONSTRAINT `fk_watchlist_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
--> statement-breakpoint
CREATE INDEX `watchlist_stock` ON `watchlist` (`stock_id`);--> statement-breakpoint
-- Daten: Die bisher gemeinsame Watchlist gilt anfangs für jede Strategie (STRATEGY_IDS in src/strategies/ids.ts).
INSERT INTO `watchlist` (`strategy_id`, `stock_id`) SELECT 'rueckflussrendite', `id` FROM `stocks` WHERE `watched` = 1;--> statement-breakpoint
INSERT INTO `watchlist` (`strategy_id`, `stock_id`) SELECT 'dividendenrendite', `id` FROM `stocks` WHERE `watched` = 1;--> statement-breakpoint
ALTER TABLE `stocks` DROP COLUMN `watched`;