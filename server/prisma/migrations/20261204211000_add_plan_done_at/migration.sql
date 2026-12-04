-- 计划整体的完成日期（只到天）。
-- 不回填历史数据：已有 DONE 的计划不知道是哪天完成的，
-- 用迁移时刻顶上会让"本月完成 N 个"凭空多出一批。
ALTER TABLE `plans` ADD COLUMN `done_at` DATE NULL;
