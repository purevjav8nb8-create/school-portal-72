do $migration$
declare
    manager_ids uuid[];
begin
    select array_agg(user_id)
    into manager_ids
    from public.teacher_profiles
    where role = 'manager'
      and lower(email) like '%@moes.edu.mn';

    if array_length(manager_ids, 1) = 1 then
        update public.teacher_profiles as teacher
        set assigned_manager_id = manager_ids[1]
        where teacher.role = 'teacher'
          and teacher.assigned_manager_id is null;

        update public.curriculum_alignment_reviews
        set manager_id = manager_ids[1]
        where manager_id is null;
    end if;
end
$migration$;
