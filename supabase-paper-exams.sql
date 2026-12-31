-- Цаасаар авсан шалгалтын оноо — SQL Editor-т Run хийнэ.

alter table quizzes add column if not exists is_paper boolean;

update quizzes set is_paper = false where is_paper is null;

alter table quizzes alter column is_paper set default false;
alter table quizzes alter column is_paper set not null;

create index if not exists quizzes_is_paper_idx on quizzes (is_paper);

drop policy if exists "Teachers update attempts" on attempts;
drop policy if exists "Teachers delete attempts" on attempts;

create policy "Teachers update attempts"
  on attempts for update to authenticated
  using (true)
  with check (true);

create policy "Teachers delete attempts"
  on attempts for delete to authenticated
  using (true);

-- Бутархай оноо хадгалах
alter table attempts alter column score type numeric(8,2) using score::numeric;
alter table attempts alter column total type numeric(8,2) using total::numeric;
