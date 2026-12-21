update public.events
set screening_room = 'LAB81/2'
where slug = 'nanegenmaanden' and screening_room is distinct from 'LAB81/2';
