ALTER TABLE `Lesson`
    ADD COLUMN `summary` VARCHAR(500) NULL,
    ADD COLUMN `overview` TEXT NULL,
    ADD COLUMN `learningObjectives` TEXT NULL,
    ADD COLUMN `notes` TEXT NULL,
    ADD COLUMN `notesPdfData` LONGBLOB NULL,
    ADD COLUMN `notesPdfName` VARCHAR(255) NULL,
    ADD COLUMN `worksheetPdfData` LONGBLOB NULL,
    ADD COLUMN `worksheetPdfName` VARCHAR(255) NULL;
