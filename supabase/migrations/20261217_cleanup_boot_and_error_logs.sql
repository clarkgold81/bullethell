-- Remove noisy pre-lobby initialization logs and existing error logs.
-- Access logs are intentionally preserved in access_logs for connection metrics.

DELETE FROM public.game_logs
WHERE event_category = 'SYSTEM'
  AND event_type IN (
      'USER_INIT_START',
      'USER_DEVICE_ALREADY_REGISTERED',
      'USER_CREATED',
      'USER_PROFILE_AUGMENTED',
      'SERVER_SYNC_COMPLETE',
      'USER_ACCESS'
  );

DELETE FROM public.game_logs
WHERE event_category = 'ERROR'
   OR event_type ILIKE '%_FAIL'
   OR event_type ILIKE '%ERROR%'
   OR event_type ILIKE '%CRITICAL%';
