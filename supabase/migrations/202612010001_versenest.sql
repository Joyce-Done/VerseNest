-- Additive VerseNest-only schema. Never run against Bible Junction.
create table public.memberships (
 user_id uuid primary key references auth.users(id) on delete cascade,
 trial_started_at timestamptz not null default now(),
 trial_ends_at timestamptz not null default (now() + interval '7 days')
);
create table public.parent_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 name text not null check(length(name) between 1 and 80), email text not null,
 marketing_opt_in boolean not null default false, consent_at timestamptz,
 consent_version text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.parent_consent_events (
 id text primary key, user_id uuid not null references auth.users(id) on delete cascade,
 email text not null, opted_in boolean not null, consent_text text not null,
 consent_version text not null, recorded_at timestamptz not null default now()
);
create table public.family_documents (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 content jsonb not null, revision bigint not null default 0 check(revision>=0), updated_at timestamptz not null default now()
);
create table public.family_history (
 owner_id uuid not null references auth.users(id) on delete cascade,
 revision bigint not null, content jsonb not null, saved_at timestamptz not null,
 primary key(owner_id,revision)
);
create table public.billing_customers (
 user_id uuid primary key references auth.users(id) on delete cascade,
 customer_id text unique not null
);
create table public.subscriptions (
 subscription_id text primary key, user_id uuid not null references auth.users(id) on delete cascade,
 status text not null, current_period_end timestamptz, price_id text,
 event_created bigint not null default 0, updated_at timestamptz not null default now()
);
create table public.legacy_account_links (
 user_id uuid primary key references auth.users(id), legacy_owner_id text unique not null
);
create table public.legacy_imports (
 legacy_owner_id text primary key, user_id uuid unique not null references auth.users(id),
 source_bundle jsonb not null, imported_at timestamptz not null default now()
);
-- Ordinary sessions may read only their own rows. Writes go through narrow RPCs.
alter table public.memberships enable row level security;
alter table public.parent_profiles enable row level security;
alter table public.parent_consent_events enable row level security;
alter table public.family_documents enable row level security;
alter table public.family_history enable row level security;
alter table public.billing_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.legacy_account_links enable row level security;
alter table public.legacy_imports enable row level security;
create policy own_membership on public.memberships for select to authenticated using(user_id=auth.uid());
create policy own_profile on public.parent_profiles for select to authenticated using(user_id=auth.uid());
create policy own_consent on public.parent_consent_events for select to authenticated using(user_id=auth.uid());
create policy own_family on public.family_documents for select to authenticated using(owner_id=auth.uid());
create policy own_history on public.family_history for select to authenticated using(owner_id=auth.uid());
create policy own_customer on public.billing_customers for select to authenticated using(user_id=auth.uid());
create policy own_subscription on public.subscriptions for select to authenticated using(user_id=auth.uid());
create policy own_link on public.legacy_account_links for select to authenticated using(user_id=auth.uid());
revoke all on public.memberships,public.parent_profiles,public.parent_consent_events,public.family_documents,public.family_history,public.billing_customers,public.subscriptions,public.legacy_account_links,public.legacy_imports from anon,authenticated;
grant select on public.memberships,public.parent_profiles,public.parent_consent_events,public.family_documents,public.family_history,public.billing_customers,public.subscriptions,public.legacy_account_links to authenticated;
grant all on public.memberships,public.parent_profiles,public.parent_consent_events,public.family_documents,public.family_history,public.billing_customers,public.subscriptions,public.legacy_account_links,public.legacy_imports to service_role;

create function public.start_trial() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.memberships(user_id) values(new.id) on conflict do nothing;
 return new;
end;$$;
create trigger versenest_start_trial after insert on auth.users for each row execute function public.start_trial();
insert into public.memberships(user_id) select id from auth.users on conflict do nothing;

create function public.save_family(p_content jsonb,p_revision bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); current_doc public.family_documents; result jsonb;
begin
 if u is null then raise exception 'unauthenticated'; end if;
 -- Serialize first saves and concurrent edits, including the no-row case.
 perform 1 from public.memberships where user_id=u for update;
 if not exists(select 1 from public.memberships where user_id=u and trial_ends_at>now())
 and not exists(select 1 from public.subscriptions where user_id=u and status='active' and current_period_end>now()) then raise exception 'subscription_required'; end if;
 if p_revision<0 or p_content is null or pg_column_size(p_content)>4000000
 or jsonb_typeof(p_content) is distinct from 'object'
 or jsonb_typeof(p_content->'children') is distinct from 'array'
 or jsonb_typeof(p_content->'verses') is distinct from 'array' then raise exception 'invalid_family'; end if;
 select * into current_doc from public.family_documents where owner_id=u;
 if (current_doc.owner_id is null and p_revision<>0) or (current_doc.owner_id is not null and current_doc.revision<>p_revision) then raise exception 'revision_conflict'; end if;
 if current_doc.owner_id is not null then
 insert into public.family_history(owner_id,revision,content,saved_at) values(u,current_doc.revision,current_doc.content,now()) on conflict do nothing;
 end if;
 insert into public.family_documents(owner_id,content,revision,updated_at) values(u,p_content,p_revision+1,now())
 on conflict(owner_id) do update set content=excluded.content,revision=excluded.revision,updated_at=excluded.updated_at
 returning jsonb_build_object('revision',revision,'updated_at',updated_at) into result;
 return result;
end;$$;

create function public.save_profile(p_name text,p_opt boolean) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); e text; old public.parent_profiles;
begin
 if u is null then raise exception 'unauthenticated'; end if;
 if length(trim(p_name)) not between 1 and 80 or p_opt is null then raise exception 'invalid_profile'; end if;
 select email into e from auth.users where id=u;
 perform 1 from public.memberships where user_id=u for update;
 select * into old from public.parent_profiles where user_id=u;
 if old.user_id is null or old.email<>e or old.marketing_opt_in<>p_opt then
 insert into public.parent_consent_events values(gen_random_uuid()::text,u,e,p_opt,'Send me VerseNest tips and updates by email. I can unsubscribe in my account settings at any time.','versenest-updates-v1',now());
 end if;
 insert into public.parent_profiles(user_id,name,email,marketing_opt_in,consent_at,consent_version)
 values(u,trim(p_name),e,p_opt,now(),'versenest-updates-v1')
 on conflict(user_id) do update set name=excluded.name,email=excluded.email,marketing_opt_in=excluded.marketing_opt_in,
 consent_at=case when parent_profiles.email=excluded.email and parent_profiles.marketing_opt_in=excluded.marketing_opt_in then parent_profiles.consent_at else excluded.consent_at end,
 consent_version=excluded.consent_version,updated_at=now();
end;$$;

create function public.sync_subscription(p_id text,p_user uuid,p_status text,p_end timestamptz,p_price text,p_event bigint) returns void language sql security definer set search_path='' as $$
 insert into public.subscriptions(subscription_id,user_id,status,current_period_end,price_id,event_created)
 values(p_id,p_user,p_status,p_end,p_price,p_event)
 on conflict(subscription_id) do update set status=excluded.status,current_period_end=excluded.current_period_end,price_id=excluded.price_id,event_created=excluded.event_created,updated_at=now()
 where public.subscriptions.user_id=excluded.user_id and public.subscriptions.event_created<=excluded.event_created;
$$;
revoke all on function public.start_trial(),public.save_family(jsonb,bigint),public.save_profile(text,boolean),public.sync_subscription(text,uuid,text,timestamptz,text,bigint) from public,anon,authenticated;
grant execute on function public.save_family(jsonb,bigint),public.save_profile(text,boolean) to authenticated;
grant execute on function public.sync_subscription(text,uuid,text,timestamptz,text,bigint) to service_role;
