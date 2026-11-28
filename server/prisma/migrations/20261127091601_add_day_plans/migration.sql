-- CreateTable
CREATE TABLE `day_plans` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `plan_date` DATE NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `day_plans_user_id_plan_date_key`(`user_id`, `plan_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `day_plan_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `day_plan_id` INTEGER NOT NULL,
    `start_time` VARCHAR(5) NOT NULL,
    `end_time` VARCHAR(5) NOT NULL,
    `content` VARCHAR(200) NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    INDEX `day_plan_items_day_plan_id_sort_order_idx`(`day_plan_id`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `day_plans` ADD CONSTRAINT `day_plans_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `day_plan_items` ADD CONSTRAINT `day_plan_items_day_plan_id_fkey` FOREIGN KEY (`day_plan_id`) REFERENCES `day_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
