-- Reverses 20261211000500. Removes the GST series and its observations.
begin;
delete from public.metric_observations where metric_id = 'IN_GST_COLLECTIONS_INR_CR';
delete from public.latest_metrics where metric_id = 'IN_GST_COLLECTIONS_INR_CR';
delete from public.metrics where id = 'IN_GST_COLLECTIONS_INR_CR';
commit;
