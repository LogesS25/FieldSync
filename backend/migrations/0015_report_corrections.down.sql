DROP TABLE consolidated_report_rejections;
DROP TABLE daily_report_rejections;
ALTER TABLE consolidated_reports DROP COLUMN rejection_comment, DROP COLUMN revision;
ALTER TABLE daily_reports DROP COLUMN rejection_comment, DROP COLUMN revision;
