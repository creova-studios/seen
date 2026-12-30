import { getSupabaseClient } from '@seen/services/supabase/client';
import { remoteAuthEnabled } from './remoteAuth';

export type EngagementKind = 'open' | 'chapter' | 'finish';

/**
 * Fire-and-forget engagement ping for creator analytics. Only platform-published stories
 * (`db_` ids) exist in the database, and only signed-in remote accounts can record —
 * catalogue reads, guests and demo mode stay purely on-device. Never throws.
 */
export function recordEngagement(kind: EngagementKind, storyId: string) {
  if (!remoteAuthEnabled() || !storyId.startsWith('db_')) return;
  void (async () => {
    try {
      const client = await getSupabaseClient();
      const { data } = await client.auth.getSession();
      if (!data.session) return;
      await client.rpc('record_engagement', { p_story_id: storyId, p_kind: kind });
    } catch {
      /* analytics must never break reading */
    }
  })();
}
