-- A village name is chosen once. To remove a rude one, edit the row here rather than deleting it: a device that
-- still holds the old name would send it again.
drop policy if exists "Google users can rename their village" on public.village_names;
revoke update on public.village_names from authenticated;
