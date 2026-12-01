-- Operator-only, atomic import. Every original row is archived before translation.
create function public.import_legacy_family(p_user uuid,p_legacy text,p_bundle jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare prior public.legacy_imports; doc jsonb; r jsonb; profile jsonb;
begin
 perform 1 from public.memberships where user_id=p_user for update;
 if not found then raise exception 'target_user_missing'; end if;
 select * into prior from public.legacy_imports where legacy_owner_id=p_legacy;
 if prior.legacy_owner_id is not null then
  if prior.user_id=p_user and prior.source_bundle=p_bundle then return 'already_imported'; end if;
  raise exception 'legacy_import_mismatch';
 end if;
 if exists(select 1 from public.family_documents where owner_id=p_user)
 or exists(select 1 from public.parent_profiles where user_id=p_user)
 or exists(select 1 from public.legacy_account_links where user_id=p_user or legacy_owner_id=p_legacy) then raise exception 'target_not_empty'; end if;
 if p_bundle->>'legacy_owner_id' is distinct from p_legacy then raise exception 'legacy_owner_mismatch'; end if;
 insert into public.legacy_imports values(p_legacy,p_user,p_bundle,now());
 insert into public.legacy_account_links values(p_user,p_legacy);
 doc:=p_bundle->'document';
 if doc is not null and doc<>'null'::jsonb then
  if doc->>'owner_id' is distinct from p_legacy then raise exception 'legacy_owner_mismatch'; end if;
  insert into public.family_documents(owner_id,content,revision,updated_at)
  values(p_user,(doc->>'content')::jsonb,(doc->>'revision')::bigint,(doc->>'updated_at')::timestamptz);
 end if;
 for r in select value from jsonb_array_elements(p_bundle->'history') loop
  if r->>'owner_id' is distinct from p_legacy then raise exception 'legacy_owner_mismatch'; end if;
  insert into public.family_history values(p_user,(r->>'revision')::bigint,(r->>'content')::jsonb,(r->>'saved_at')::timestamptz);
 end loop;
 profile:=p_bundle->'profile';
 if profile is not null and profile<>'null'::jsonb then
  insert into public.parent_profiles(user_id,name,email,marketing_opt_in,consent_at,consent_version,created_at,updated_at)
  values(p_user,profile->>'name',profile->>'email',(profile->>'marketing_opt_in')::int=1,(profile->>'consent_at')::timestamptz,profile->>'consent_version',(profile->>'created_at')::timestamptz,(profile->>'updated_at')::timestamptz);
 end if;
 for r in select value from jsonb_array_elements(p_bundle->'consent') loop
  if r->>'user_id' is distinct from p_legacy then raise exception 'legacy_owner_mismatch'; end if;
  insert into public.parent_consent_events values(r->>'id',p_user,r->>'email',(r->>'opted_in')::int=1,r->>'consent_text',r->>'consent_version',(r->>'recorded_at')::timestamptz);
 end loop;
 return 'imported';
end;$$;
revoke all on function public.import_legacy_family(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.import_legacy_family(uuid,text,jsonb) to service_role;
