CREATE TABLE `CourseImage` (
  `courseId` VARCHAR(191) NOT NULL,
  `mimeType` VARCHAR(32) NOT NULL,
  `imageData` LONGBLOB NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`courseId`),
  CONSTRAINT `CourseImage_courseId_fkey`
    FOREIGN KEY (`courseId`) REFERENCES `Course`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
