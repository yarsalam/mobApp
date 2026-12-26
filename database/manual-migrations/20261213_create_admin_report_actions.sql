-- Yarsalam: idempotency receipts for administrative report actions.
-- Apply only to an explicitly verified target database.
-- DB_SYNC must remain false.
-- This migration is intentionally not executed automatically.

CREATE TABLE `admin_report_actions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `actorId` varchar(128) NOT NULL,
  `operationId` varchar(96) NOT NULL,
  `reportId` int NOT NULL,
  `actionType` varchar(16) NOT NULL,
  `requestHash` char(64) NOT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'completed',
  `result` json NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `UQ_admin_report_actions_actor_operation` (`actorId`, `operationId`),
  KEY `IDX_admin_report_actions_report_created` (`reportId`, `createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Rollback (manual; review before execution):
-- DROP TABLE `admin_report_actions`;
