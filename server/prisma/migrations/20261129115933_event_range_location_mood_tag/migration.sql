/*
  Warnings:

  - You are about to drop the column `category` on the `events` table. All the data in the column will be lost.
  - You are about to drop the column `happened_at` on the `events` table. All the data in the column will be lost.
  - You are about to drop the `event_tags` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `tags` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `location` to the `events` table without a default value. This is not possible if the table is not empty.
  - Added the required column `start_date` to the `events` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE `event_tags` DROP FOREIGN KEY `event_tags_event_id_fkey`;

-- DropForeignKey
ALTER TABLE `event_tags` DROP FOREIGN KEY `event_tags_tag_id_fkey`;

-- DropForeignKey
ALTER TABLE `events` DROP FOREIGN KEY `events_user_id_fkey`;

-- DropForeignKey
ALTER TABLE `tags` DROP FOREIGN KEY `tags_user_id_fkey`;

-- DropIndex
DROP INDEX `events_user_id_happened_at_idx` ON `events`;

-- AlterTable
ALTER TABLE `events` DROP COLUMN `category`,
    DROP COLUMN `happened_at`,
    ADD COLUMN `end_date` DATE NULL,
    ADD COLUMN `end_time` VARCHAR(5) NULL,
    ADD COLUMN `location` VARCHAR(100) NOT NULL,
    ADD COLUMN `mood` VARCHAR(10) NOT NULL DEFAULT '开心',
    ADD COLUMN `start_date` DATE NOT NULL,
    ADD COLUMN `start_time` VARCHAR(5) NULL,
    ADD COLUMN `tag` VARCHAR(10) NOT NULL DEFAULT '其他';

-- DropTable
DROP TABLE `event_tags`;

-- DropTable
DROP TABLE `tags`;

-- CreateIndex
CREATE INDEX `events_user_id_start_date_idx` ON `events`(`user_id`, `start_date`);

-- AddForeignKey
-- ★ 手工修正：原版这里 Prisma 生成了一句
--   ALTER TABLE `day_plan_items` ADD CONSTRAINT `day_plan_items_day_plan_id_fkey` ...
--   但那条外键在库里已经存在，重复添加会报 1826（Duplicate foreign key constraint name）。
--   同时它漏掉了上面第 19 行删掉的 events_user_id_fkey —— 那才是真正需要补回来的。
ALTER TABLE `events` ADD CONSTRAINT `events_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
