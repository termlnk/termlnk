DROP INDEX `idx_collab_invite_token_status`;--> statement-breakpoint
DROP INDEX `idx_collab_invite_token_exp`;--> statement-breakpoint
DROP INDEX `idx_collab_invite_token_session_id`;--> statement-breakpoint
DROP INDEX `idx_sync_outbox_resource`;--> statement-breakpoint
DROP INDEX `idx_sync_outbox_client_mut_id`;--> statement-breakpoint
DROP TABLE `collab_invite_token`;--> statement-breakpoint
DROP TABLE `sync_cursor`;--> statement-breakpoint
DROP TABLE `sync_field_meta`;--> statement-breakpoint
DROP TABLE `sync_outbox`;--> statement-breakpoint
DROP TABLE `sync_row_meta`;--> statement-breakpoint
CREATE TABLE `sync_row_meta` (
	`resource` text NOT NULL,
	`entity_id` text NOT NULL,
	`hash` text NOT NULL,
	`updated_at` integer NOT NULL,
	`device_id` text NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	CONSTRAINT `sync_row_meta_pk` PRIMARY KEY(`resource`, `entity_id`)
);