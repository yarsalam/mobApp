-- Yarsalam: administrative user blocks and immutable action history.
-- Target: explicitly verified local yarsalam database.
-- DB_SYNC must remain false.
-- Manual execution only, after a verified database backup.
-- No existing user or application rows are modified or deleted.

CREATE TABLE `admin_user_blocks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `actorType` varchar(16) NOT NULL,
  `actorId` int DEFAULT NULL,
  `source` varchar(32) NOT NULL,
  `reason` text NOT NULL,
  `startsAt` datetime(3) NOT NULL,
  `endsAt` datetime(3) DEFAULT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'active',
  `operationId` varchar(128) NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `UQ_admin_user_blocks_operationId` (`operationId`),
  KEY `IDX_admin_user_blocks_user_status` (`userId`, `status`),
  KEY `IDX_admin_user_blocks_status_ends_at` (`status`, `endsAt`),
  CONSTRAINT `FK_admin_user_blocks_user`
    FOREIGN KEY (`userId`) REFERENCES `user` (`id`)
    ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `admin_user_block_actions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `adminUserBlockId` int NOT NULL,
  `actorType` varchar(16) NOT NULL,
  `actorId` int DEFAULT NULL,
  `actionType` varchar(24) NOT NULL,
  `reason` text DEFAULT NULL,
  `previousEndsAt` datetime(3) DEFAULT NULL,
  `newEndsAt` datetime(3) DEFAULT NULL,
  `operationId` varchar(128) NOT NULL,
  `metadata` json DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `UQ_admin_user_block_actions_operationId` (`operationId`),
  KEY `IDX_admin_user_block_actions_block_created`
    (`adminUserBlockId`, `createdAt`),
  CONSTRAINT `FK_admin_user_block_actions_block`
    FOREIGN KEY (`adminUserBlockId`)
    REFERENCES `admin_user_blocks` (`id`)
    ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Manual rollback only after reviewing dependent data:
-- DROP TABLE `admin_user_block_actions`;
-- DROP TABLE `admin_user_blocks`;
