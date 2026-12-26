# Fiixup admin

Start with the [shared code map](../fiixup_nextjs/docs/CODE_MAP.md) and open the relevant route and editor. The admin may save JSON that older public pages already use. Follow the shared payload readers before changing fields.

- `app/(admin)/` owns the admin routes and the screen-specific save workflow.
- `components/posts/editor/` owns the block picker, field editors, and reusable block library. Use existing fields when adding a block.
- `components/page-builder/` owns layouts and the visual preview. Use the private preview and configuration patterns already in the app.
- `lib/` owns CMS access, shared data models, and server actions. Mutating server actions use the existing admin access check.

Preview blog content through the public draft route. The public site and its draft preview share the same renderer.
