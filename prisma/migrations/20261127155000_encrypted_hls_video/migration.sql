-- Add encrypted HLS storage fields before migrating existing premium providers.
ALTER TABLE `Lesson`
    ADD COLUMN `hlsPath` VARCHAR(191) NULL,
    ADD COLUMN `hlsKey` CHAR(32) NULL;

-- Expand the enum, migrate old Bunny-backed lessons, then remove the old value.
ALTER TABLE `Lesson`
    MODIFY COLUMN `provider` ENUM('youtube', 'bunny', 'r2') NOT NULL;

UPDATE `Lesson`
SET `provider` = 'r2'
WHERE `provider` = 'bunny';

ALTER TABLE `Lesson`
    MODIFY COLUMN `provider` ENUM('youtube', 'r2') NOT NULL;

ALTER TABLE `Lesson`
    DROP COLUMN `bunnyVideoId`;
