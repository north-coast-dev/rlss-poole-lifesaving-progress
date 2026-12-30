# RLSS Poole Lifesaving Progress — starter

This is a starter project for the agreed app structure, not a production-ready deployment.

## Included
- React + Vite front end
- Supabase email/password sign-in
- Role-aware dashboard shell
- Supabase schema with RLS policies
- Rookies (9 levels) and NLA (3 levels), 20 sections each
- One active award per child
- Trainer/admin read and write access
- Parent read-only access to linked child records

## Before real use
1. Create a Supabase project.
2. Run `supabase/schema.sql` in the SQL Editor.
3. Copy `.env.example` to `.env.local` and add the project URL and public anon/publishable key.
4. Put the supplied logo at `public/rlss-poole-logo.jpeg`.
5. Run `npm install`, then `npm run dev`.

## Account setup
- Disable public sign-ups in Supabase Auth.
- Create accounts through a controlled administrator process.
- Add a matching `profiles` row for each auth user with role `trainer`, `parent`, or `admin`.
- Add `parent_child_links` rows to link each parent to their own child.
- Trainers can see all children, as requested. Parents can only read children linked to their account.
- Do not put the Supabase service-role key in the browser or in `.env.local`.

## Important limitations
- The dashboard is an initial scaffold. Trainer forms for editing award sections and recording attendance, admin account-management screens, and full reporting still need implementation.
- The schema uses generic Section 1–20 labels because the detailed official section names have not yet been supplied.
- Review and test all database policies, backups, retention, consent, safeguarding, and UK GDPR requirements before entering real children's information. A free-tier project is not a guarantee of free operation at high usage.
- This project is not affiliated with or endorsed by RLSS UK. Use of the supplied logo/branding should be confirmed as authorised by its owner.
