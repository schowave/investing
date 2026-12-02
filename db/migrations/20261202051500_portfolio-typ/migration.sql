CREATE TABLE `comdirect_depots` (
	`depot_id` text PRIMARY KEY,
	`display_id` text NOT NULL,
	`seen_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `portfolios` ADD `source` text DEFAULT 'hand' NOT NULL;--> statement-breakpoint
ALTER TABLE `unmatched_positions` ADD `name` text;--> statement-breakpoint
UPDATE `portfolios` SET `source` = 'wikifolio' WHERE `wikifolio` IS NOT NULL;--> statement-breakpoint
UPDATE `portfolios` SET `source` = 'comdirect' WHERE `wikifolio` IS NULL AND `comdirect_depot_id` IS NOT NULL;
