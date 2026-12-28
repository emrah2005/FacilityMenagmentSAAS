-- Before Supabase sends a file, it asks for the file's details in a separate step.
-- Visitors need that step too, for the same photos as before. Listing stays impossible.
alter policy "visitors open public work order photos" on storage.objects
  using (
    bucket_id = 'work-order-photos'
    and (
      storage.allow_only_operation('object.get_authenticated')
      or storage.allow_only_operation('object.get_authenticated_info')
    )
    and private.visitor_may_see_photo(name)
  );
