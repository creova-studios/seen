import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, type SeenNotification } from '@seen/services';
import { t } from '../data';
import { useApp } from '../storage';
import { c, font, gutter, radius, space } from '../theme';
import { Button, Press } from '../ui';

const ICON: Record<SeenNotification['type'], string> = { story: '▤', funding: '◈', money: '¤', moderation: '◉' };

/** Notifications inbox: funding deadlines, new stories and account notices from the shared service. */
export function Notifications() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { lang } = useApp();
  const [list, setList] = useState<SeenNotification[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    setLoadError(false);
    try {
      setList(await api.notifications.list());
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await load(true);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void load();
  }, [load]);

  const unread = list?.filter(n => !n.read).length ?? 0;

  const markRead = (n: SeenNotification) => {
    if (n.read) return;
    setList(prev => prev?.map(x => (x.id === n.id ? { ...x, read: true } : x)) ?? prev);
    api.notifications.markRead(n.id).catch(() => {});
  };

  const open = (n: SeenNotification) => {
    markRead(n);
    const target = n.target;
    if (!target) return;
    if (target.screen === 'story' && target.id) nav.navigate('Story', { id: target.id });
    else if (target.screen === 'opportunity') nav.navigate('FundingDetail', { id: target.id });
    else if (target.screen === 'creator' && target.id) nav.navigate('Creator', { id: target.id });
    else if (target.screen === 'collection' && target.id) nav.navigate('CollectionDetail', { id: target.id });
    else if (target.screen === 'moderation') nav.navigate('CreateHub');
  };

  const markAll = async () => {
    setActionError(null);
    try {
      await api.notifications.markAllRead();
      setList(prev => prev?.map(n => ({ ...n, read: true })) ?? prev);
    } catch {
      setActionError(t('native.notif.err', lang));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.xxl }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor="#fff" colors={['#fff']} />}>
        <View style={styles.head}>
          <Press accessibilityRole="button" accessibilityLabel={t('guest.auth.close', lang)} onPress={() => nav.goBack()} style={styles.back}>
            <Text style={{ color: c.text, fontSize: 18 }}>←</Text>
          </Press>
          <Text style={styles.h1} accessibilityRole="header">{t('account.notif.title', lang)}</Text>
          {unread > 0 && <Button label={t('native.notif.markAll', lang)} variant="secondary" onPress={() => void markAll()} />}
        </View>
        {actionError ? <Text style={styles.error} accessibilityRole="alert">{actionError}</Text> : null}
        {loading ? (
          <ActivityIndicator color="#fff" style={{ marginTop: space.xxl }} />
        ) : loadError ? (
          <Text style={styles.error} accessibilityRole="alert">{t('native.privacy.err', lang)}</Text>
        ) : !list?.length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('native.notif.emptyTitle', lang)}</Text>
            <Text style={styles.note}>{t('native.notif.emptyBody', lang)}</Text>
          </View>
        ) : (
          list.map(n => (
            <Pressable key={n.id} accessibilityRole="button" onPress={() => open(n)} style={styles.item}>
              <View style={styles.icon}>
                <Text style={{ color: c.accent, fontSize: 16 }}>{ICON[n.type] ?? '◉'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.titleRow}>
                  <Text style={[styles.itemTitle, !n.read && styles.itemTitleUnread]}>{n.title}</Text>
                  {!n.read && <View style={styles.dot} accessibilityLabel={t('native.notif.unread', lang)} />}
                </View>
                <Text style={styles.itemBody}>{n.body}</Text>
                <Text style={styles.itemMeta}>{new Date(n.createdAt).toLocaleDateString()}</Text>
              </View>
              {n.target ? <Text style={{ color: c.muted, fontSize: 16 }}>›</Text> : null}
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: gutter, marginBottom: space.lg, gap: space.md },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' },
  h1: { color: c.text, fontFamily: font.display, fontSize: 32, flex: 1 },
  card: { marginHorizontal: gutter, marginTop: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: space.lg },
  cardTitle: { color: c.text, fontSize: 15, fontWeight: '600' },
  note: { color: c.secondary, fontSize: 15, lineHeight: 22, marginTop: space.sm },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginHorizontal: gutter, marginTop: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: space.lg, minHeight: 44 },
  icon: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  itemTitle: { color: c.secondary, fontSize: 14, flex: 1 },
  itemTitleUnread: { color: c.text, fontWeight: '600' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent },
  itemBody: { color: c.secondary, fontSize: 13, lineHeight: 19, marginTop: space.xs },
  itemMeta: { color: c.muted, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', marginTop: space.sm },
  error: { color: c.error, fontSize: 14, marginHorizontal: gutter, marginTop: space.xl },
});
