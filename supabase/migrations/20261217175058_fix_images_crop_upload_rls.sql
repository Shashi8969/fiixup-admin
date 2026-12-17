-- Enable SELECT only during authenticated image upload/upsert.
-- Applied to production as migration 20261217175058.
-- No public listing permission or RLS bypass is granted.
-- Rollback: DROP POLICY IF EXISTS authenticated_select_images_for_upload ON storage.objects;
CREATE POLICY authenticated_select_images_for_upload
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'images'
  AND (SELECT auth.uid()) IS NOT NULL
  AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true'
  AND storage.allow_only_operation('storage.object.upload')
);
