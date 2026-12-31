-- Цаасан шалгалтын бутархай оноо — SQL Editor-т Run хийнэ.
-- supabase-paper-exams.sql-ийг өмнө нь ажиллуулсан бол зөвхөн энэ файлыг Run хийж болно.

alter table attempts alter column score type numeric(8,2) using score::numeric;
alter table attempts alter column total type numeric(8,2) using total::numeric;
