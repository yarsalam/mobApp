-- Yarsalam: persistent moderation penalty state and immutable event ledger.
-- Apply only to an explicitly verified target database.
-- DB_SYNC must remain false.
-- This migration is intentionally not executed automatically.

CREATE TABLE `moderation_penalty_states` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `activePenalty` decimal(12,6) NOT NULL DEFAULT 0,
  `cyclePenaltyBaseline` decimal(12,6) NOT NULL DEFAULT 0,
  `cycleStartedAt` datetime(3) DEFAULT NULL,
  `cycleNumber` int unsigned NOT NULL DEFAULT 0,
  `lastViolationAt` datetime(3) DEFAULT NULL,
  `recoveryNotificationSentAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `UQ_moderation_penalty_states_user_id` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `moderation_penalty_events` (
  `id` int NOT NULL AUTO_INCREMENT,
  `eventKey` varchar(191) NOT NULL,
  `userId` int NOT NULL,
  `eventType` varchar(32) NOT NULL,
  `severity` varchar(20) DEFAULT NULL,
  `penaltyAmount` decimal(12,6) NOT NULL DEFAULT 0,
  `recoveredAmount` decimal(12,6) NOT NULL DEFAULT 0,
  `activePenaltyAfter` decimal(12,6) NOT NULL DEFAULT 0,
  `cycleNumber` int unsigned NOT NULL DEFAULT 0,
  `source` varchar(64) DEFAULT NULL,
  `referenceId` varchar(191) DEFAULT NULL,
  `occurredAt` datetime(3) NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `UQ_moderation_penalty_events_event_key` (`eventKey`),
  KEY `IDX_moderation_penalty_events_user_occurred` (`userId`, `occurredAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Rollback (manual; review before execution):
-- DROP TABLE `moderation_penalty_events`;
-- DROP TABLE `moderation_penalty_states`;
