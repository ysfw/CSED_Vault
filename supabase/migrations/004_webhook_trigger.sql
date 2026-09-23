-- Migration 004: Create Webhook Trigger for Push Notifications
-- Run this in Supabase SQL editor to wire up the posts table to your Edge Function.

CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION public.notify_users_on_post()
RETURNS TRIGGER AS $$
DECLARE
  edge_function_url text := 'https://stlzikdboqpnolxibsnq.supabase.co/functions/v1/notify-users';
  anon_key text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN0bHppa2Rib3Fwbm9seGlic25xIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAxNTExMTcsImV4cCI6MjEwNTcyNzExN30.CQikcTwuHB2zmikRnaL7WD0pcFieLOopADKtyzwcRbg';
  payload jsonb;
BEGIN
  -- Construct payload similar to standard Supabase Database Webhooks
  payload := json_build_object(
    'type', 'INSERT',
    'table', 'posts',
    'record', row_to_json(NEW)
  );

  -- Perform background HTTP POST using pg_net extension
  PERFORM net.http_post(
    url := edge_function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || anon_key
    ),
    body := payload
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Remove the trigger if it already exists to allow safe re-running
DROP TRIGGER IF EXISTS trigger_notify_users_on_post ON public.posts;

-- Attach the trigger to the posts table
CREATE TRIGGER trigger_notify_users_on_post
AFTER INSERT ON public.posts
FOR EACH ROW
EXECUTE FUNCTION public.notify_users_on_post();
