ALTER TABLE `Lesson`
    DROP FOREIGN KEY `CourseModule_courseId_fkey`;

ALTER TABLE `CourseModule`
    ADD CONSTRAINT `CourseModule_courseId_fkey`
        FOREIGN KEY (`courseId`) REFERENCES `Course`(`id`)
        ON DELETE CASCADE ON UPDATE CASCADE;
