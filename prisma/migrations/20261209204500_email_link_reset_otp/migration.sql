ALTER TABLE `PendingRegistration`
  MODIFY `otpHash` CHAR(64) NULL,
  MODIFY `otpSalt` VARCHAR(128) NULL,
  MODIFY `otpExpiresAt` DATETIME(3) NULL,
  ADD COLUMN `phone` VARCHAR(24) NULL,
  ADD COLUMN `verificationTokenHash` CHAR(64) NULL,
  ADD UNIQUE INDEX `PendingRegistration_verificationTokenHash_key` (`verificationTokenHash`);

CREATE TABLE `PasswordResetOtp` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `otpHash` CHAR(64) NOT NULL,
  `salt` CHAR(32) NOT NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `expiresAt` DATETIME(3) NOT NULL,
  `usedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `PasswordResetOtp_userId_expiresAt_idx` (`userId`, `expiresAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `PasswordResetOtp_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `User`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
