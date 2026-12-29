CREATE TABLE `Exam` (
    `id` VARCHAR(191) NOT NULL,
    `moduleId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `description` TEXT NOT NULL,
    `durationMin` INTEGER NULL,
    `passPercent` INTEGER NOT NULL DEFAULT 0,
    `maxAttempts` INTEGER NOT NULL DEFAULT 1,
    `revealAnswers` ENUM('after_submit', 'after_last_attempt', 'never') NOT NULL DEFAULT 'after_last_attempt',
    `shuffleQuestions` BOOLEAN NOT NULL DEFAULT false,
    `published` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Exam_moduleId_key`(`moduleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ExamQuestion` (
    `id` VARCHAR(191) NOT NULL,
    `examId` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,
    `type` ENUM('single', 'multi', 'written') NOT NULL,
    `text` TEXT NOT NULL,
    `marks` INTEGER NOT NULL,
    `explanation` TEXT NULL,

    UNIQUE INDEX `ExamQuestion_examId_position_key`(`examId`, `position`),
    INDEX `ExamQuestion_examId_idx`(`examId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ExamOption` (
    `id` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,
    `text` VARCHAR(1000) NOT NULL,
    `isCorrect` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `ExamOption_questionId_position_key`(`questionId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ExamAttempt` (
    `id` VARCHAR(191) NOT NULL,
    `examId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `status` ENUM('in_progress', 'submitted', 'graded') NOT NULL DEFAULT 'in_progress',
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `submittedAt` DATETIME(3) NULL,
    `mcqScore` INTEGER NULL,
    `writtenScore` INTEGER NULL,
    `totalScore` INTEGER NULL,
    `maxScore` INTEGER NOT NULL,

    INDEX `ExamAttempt_examId_userId_idx`(`examId`, `userId`),
    INDEX `ExamAttempt_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ExamAnswer` (
    `id` VARCHAR(191) NOT NULL,
    `attemptId` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NOT NULL,
    `selectedOptionIds` JSON NOT NULL,
    `writtenText` TEXT NULL,
    `isCorrect` BOOLEAN NULL,
    `awardedMarks` INTEGER NULL,
    `feedback` TEXT NULL,

    UNIQUE INDEX `ExamAnswer_attemptId_questionId_key`(`attemptId`, `questionId`),
    INDEX `ExamAnswer_questionId_idx`(`questionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Exam`
    ADD CONSTRAINT `Exam_moduleId_fkey`
    FOREIGN KEY (`moduleId`) REFERENCES `CourseModule`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `ExamQuestion`
    ADD CONSTRAINT `ExamQuestion_examId_fkey`
    FOREIGN KEY (`examId`) REFERENCES `Exam`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `ExamOption`
    ADD CONSTRAINT `ExamOption_questionId_fkey`
    FOREIGN KEY (`questionId`) REFERENCES `ExamQuestion`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `ExamAttempt`
    ADD CONSTRAINT `ExamAttempt_examId_fkey`
    FOREIGN KEY (`examId`) REFERENCES `Exam`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `ExamAttempt_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `User`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `ExamAnswer`
    ADD CONSTRAINT `ExamAnswer_attemptId_fkey`
    FOREIGN KEY (`attemptId`) REFERENCES `ExamAttempt`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `ExamAnswer_questionId_fkey`
    FOREIGN KEY (`questionId`) REFERENCES `ExamQuestion`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;
