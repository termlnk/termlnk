DELETE FROM `chat_message` WHERE `hidden_in_ui` = 1;--> statement-breakpoint
ALTER TABLE `chat_message` ADD `agent_messages` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_message` DROP COLUMN `hidden_in_ui`;