ALTER TABLE `stocks` ADD `source` text DEFAULT 'eodhd' NOT NULL;--> statement-breakpoint
ALTER TABLE `stocks` ADD `yahoo_symbol` text;