-- AI-001: Create persistent feature-learning tables.
-- Apply only after confirming the target database is the local yarsalam DB.
-- This file is intentionally not executed automatically.

CREATE TABLE `feature_learning_receipts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `eventId` int NOT NULL,
  `effectType` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` int NOT NULL,
  `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_feature_learning_event_effect` (`eventId`, `effectType`)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `feature_weight_states` (
  `key` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `weights` json NOT NULL,
  `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
