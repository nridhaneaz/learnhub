ALTER TABLE `CourseModule`
    ADD COLUMN `resourcePdfData` LONGBLOB NULL,
    ADD COLUMN `resourcePdfName` VARCHAR(255) NULL;
