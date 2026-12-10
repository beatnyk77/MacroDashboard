-- Reverses 20261211000400. Removes the composite series and its observations.
begin;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'sync-net-liquidity-zscore-daily') THEN
    PERFORM cron.unschedule('sync-net-liquidity-zscore-daily');
  END IF;
END $$;

drop function if exists public.sync_net_liquidity_zscore();
delete from public.metric_observations where metric_id = 'gq_net_liquidity_zscore';
delete from public.latest_metrics where metric_id = 'gq_net_liquidity_zscore';
delete from public.metrics where id = 'gq_net_liquidity_zscore';

commit;
