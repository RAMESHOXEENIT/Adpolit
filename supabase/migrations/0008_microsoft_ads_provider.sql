-- Add Microsoft Advertising to the shared, normalized ad provider model.
alter table public.ad_connections
  drop constraint if exists ad_connections_provider_check,
  add constraint ad_connections_provider_check
    check (provider in ('google', 'meta', 'microsoft'));

alter table public.campaigns
  drop constraint if exists campaigns_provider_check,
  add constraint campaigns_provider_check
    check (provider in ('google', 'meta', 'microsoft'));

alter table public.ad_groups
  drop constraint if exists ad_groups_provider_check,
  add constraint ad_groups_provider_check
    check (provider in ('google', 'meta', 'microsoft'));

alter table public.ads
  drop constraint if exists ads_provider_check,
  add constraint ads_provider_check
    check (provider in ('google', 'meta', 'microsoft'));

alter table public.performance_data
  drop constraint if exists performance_data_provider_check,
  add constraint performance_data_provider_check
    check (provider in ('google', 'meta', 'microsoft'));

alter table public.campaign_changes
  drop constraint if exists campaign_changes_provider_check,
  add constraint campaign_changes_provider_check
    check (provider in ('google', 'meta', 'microsoft'));
