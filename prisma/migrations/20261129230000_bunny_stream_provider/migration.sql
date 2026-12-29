ALTER TABLE `Lesson`
    MODIFY COLUMN `provider` ENUM('youtube', 'r2', 'bunny') NOT NULL,
    ADD COLUMN `bunnyVideoId` VARCHAR(191) NULL;
