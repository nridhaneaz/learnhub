CREATE TABLE `CourseModule` (
    `id` VARCHAR(191) NOT NULL,
    `courseId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,

    UNIQUE INDEX `CourseModule_courseId_position_key`(`courseId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `CourseModule` (`id`, `courseId`, `title`, `position`)
SELECT CONCAT('legacy-module-1-', `id`), `id`, 'Module 1: Getting Started', 1
FROM `Course`;

INSERT INTO `CourseModule` (`id`, `courseId`, `title`, `position`)
SELECT CONCAT('legacy-module-2-', `id`), `id`, 'Module 2: Daily Conversations', 2
FROM `Course`;

INSERT INTO `CourseModule` (`id`, `courseId`, `title`, `position`)
SELECT CONCAT('legacy-module-3-', `id`), `id`, 'Module 3: Speak with Confidence', 3
FROM `Course`;

ALTER TABLE `Lesson`
    ADD COLUMN `moduleId` VARCHAR(191) NULL;

UPDATE `Lesson`
SET `moduleId` = CONCAT(
    'legacy-module-',
    CASE
        WHEN `position` <= 3 THEN '1-'
        WHEN `position` <= 8 THEN '2-'
        ELSE '3-'
    END,
    `courseId`
);

ALTER TABLE `Lesson`
    MODIFY COLUMN `moduleId` VARCHAR(191) NOT NULL,
    ADD INDEX `Lesson_moduleId_idx`(`moduleId`),
    ADD CONSTRAINT `CourseModule_courseId_fkey`
        FOREIGN KEY (`courseId`) REFERENCES `Course`(`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `Lesson_moduleId_fkey`
        FOREIGN KEY (`moduleId`) REFERENCES `CourseModule`(`id`)
        ON DELETE CASCADE ON UPDATE CASCADE;
