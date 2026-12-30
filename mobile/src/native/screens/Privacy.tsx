import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ServiceError, type Note, type NotificationPrefs } from '@seen/services';
import { getLocalizedText, t, usePublicStories } from '../data';
import { refreshDeadlineAlerts } from '../deadlineAlerts';
import { ConfirmSheet } from '../Safety';
import { useApp } from '../storage';
import { usePlayer } from '../player';
import { c, font, gutter, radius, space } from '../theme';
import { Button, Press } from '../ui';

/** Account and privacy for the native app: the private notes inbox and blocked accounts. */
export function Privacy() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { lang, user, deleteAccount } = useApp();
  const player = usePlayer();
  const stories = usePublicStories();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [blocked, setBlocked] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'block'; note: Note } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setNotes([]);
      setBlocked([]);
      setLoading(false);
      setLoadError(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const [n, b] = await Promise.all([api.notes.received(), api.blocks.list()]);
      setNotes(n);
      setBlocked(b);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let live = true;
    api.preferences.get().then(p => live && setPrefs(p)).catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const setPref = async (key: keyof NotificationPrefs, value: boolean) => {
    if (!prefs) return;
    const previous = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setActionError(null);
    try {
      await api.preferences.set(next);
      void refreshDeadlineAlerts();
    } catch {
      setPrefs(previous);
      setActionError(t('account.notif.err', lang));
    }
  };

  const doDelete = async () => {
    setConfirmDelete(false);
    setActionError(null);
    player.stop();
    try {
      await deleteAccount();
    } catch {
      setActionError(t('account.delete.err', lang));
    }
  };

  const run = async (fn: () => Promise<void>, failKey: Parameters<typeof t>[0], ok?: string) => {
    setActionError(null);
    setNotice(null);
    try {
      await fn();
      if (ok) setNotice(ok);
      await load();
    } catch (e) {
      setActionError(e instanceof ServiceError && e.code === 'offline' ? t('auth.offline', lang) : t(failKey, lang));
    }
  };

  const removeNote = (note: Note) => {
    setConfirm(null);
    void run(async () => { await api.notes.remove(note.id); }, 'inbox.err.delete');
  };

  const blockSender = (note: Note) => {
    setConfirm(null);
    void run(async () => { await api.notes.blockSender(note.id); }, 'inbox.err.block', t('inbox.blocked', lang));
  };

  const unblock = (id: string) => {
    void run(async () => { await api.blocks.unblock(id); }, 'account.blocked.err', t('account.blocked.done', lang));
  };

  const titleFor = (id: string) => {
    const s = stories.find(x => x.id === id);
    return s ? getLocalizedText(s.title, lang) : id;
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.xxl }} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <Press accessibilityRole="button" accessibilityLabel={t('guest.auth.close', lang)} onPress={() => nav.goBack()} style={styles.back}>
            <Text style={{ color: c.text, fontSize: 18 }}>←</Text>
          </Press>
          <Text style={styles.h1} accessibilityRole="header">{t('account.title', lang)}</Text>
        </View>

        <Text style={styles.h2}>{t('account.privacy.title', lang)}</Text>
        <Text style={styles.note}>{t('account.privacy.body', lang)}</Text>

        <View style={styles.section}>
          <Text style={styles.h2}>{t('account.notif.title', lang)}</Text>
          <Text style={styles.note}>{t('account.notif.sub', lang)}</Text>
          {(
            [
              ['newStories', 'account.notif.stories', 'account.notif.stories.d'],
              ['fundingDeadlines', 'account.notif.funding', 'account.notif.funding.d'],
              ['replies', 'account.notif.replies', 'account.notif.replies.d'],
            ] as const
          ).map(([key, labelKey, descKey]) => {
            const on = prefs?.[key] ?? true;
            return (
              <Press key={key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => void setPref(key, !on)} style={styles.prefRow}>
                <View style={[styles.check, on && styles.checkOn]}>{on ? <Text style={{ color: '#000', fontSize: 12 }}>✓</Text> : null}</View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.prefLabel}>{t(labelKey, lang)}</Text>
                  <Text style={styles.reasonDesc}>{t(descKey, lang)}</Text>
                </View>
              </Press>
            );
          })}
          <Text style={styles.note}>{t('account.notif.note', lang)}</Text>
        </View>

        {!user ? (
          <View style={styles.section}>
            <Text style={styles.h2}>{t('inbox.title', lang)}</Text>
            <Text style={styles.note}>{t('account.signinToManage', lang)}</Text>
            <View style={{ alignSelf: 'flex-start', marginTop: space.md }}>
              <Button label={t('guest.cta.create', lang)} onPress={() => nav.navigate('Account', { mode: 'signup' })} />
            </View>
          </View>
        ) : loading ? (
          <ActivityIndicator color="#fff" style={{ marginTop: space.xxl }} />
        ) : loadError ? (
          <Text style={styles.error} accessibilityRole="alert">{t('native.privacy.err', lang)}</Text>
        ) : (
          <>
            <View style={styles.section}>
              <Text style={styles.h2}>{t('inbox.title', lang)}</Text>
              <Text style={styles.note}>{t('inbox.intro', lang)}</Text>
              {notice ? <Text style={styles.notice} accessibilityLiveRegion="polite">{notice}</Text> : null}
              {actionError ? <Text style={styles.error} accessibilityRole="alert">{actionError}</Text> : null}
              {!notes?.length ? (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>{t('inbox.emptyTitle', lang)}</Text>
                  <Text style={styles.note}>{t('inbox.emptyBody', lang)}</Text>
                </View>
              ) : (
                notes.map(n => (
                  <View key={n.id} style={styles.card}>
                    <Text style={styles.cardMeta}>{n.senderName ?? t('inbox.anonymous', lang)}</Text>
                    <Text style={styles.story}>{titleFor(n.storyId)}</Text>
                    <Text style={styles.noteBody}>{n.body}</Text>
                    <Text style={styles.cardMeta}>{new Date(n.createdAt).toLocaleDateString()}</Text>
                    <View style={styles.rowActions}>
                      <Press accessibilityRole="button" accessibilityLabel={t('inbox.blockConfirm', lang)} onPress={() => setConfirm({ kind: 'block', note: n })} style={styles.action}>
                        <Text style={styles.actionText}>{t('inbox.block', lang)}</Text>
                      </Press>
                      <Press accessibilityRole="button" accessibilityLabel={t('inbox.deleteConfirm', lang)} onPress={() => setConfirm({ kind: 'delete', note: n })} style={styles.action}>
                        <Text style={styles.actionText}>{t('inbox.delete', lang)}</Text>
                      </Press>
                    </View>
                  </View>
                ))
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.h2}>{t('account.blocked.title', lang)}</Text>
              {!blocked?.length ? (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>{t('account.blocked.empty', lang)}</Text>
                  <Text style={styles.note}>{t('account.blocked.emptyBody', lang)}</Text>
                </View>
              ) : (
                blocked.map((id, i) => (
                  <View key={id} style={[styles.card, styles.blockedRow]}>
                    <Text style={styles.cardTitle}>{t('account.blocked.reader', lang, { n: String(i + 1) })}</Text>
                    <Press accessibilityRole="button" accessibilityLabel={t('account.blocked.unblock', lang)} onPress={() => unblock(id)} style={styles.action}>
                      <Text style={styles.actionText}>{t('account.blocked.unblock', lang)}</Text>
                    </Press>
                  </View>
                ))
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.h2}>{t('account.data.title', lang)}</Text>
              <View style={styles.card}>
                <Button label={t('account.delete', lang)} variant="secondary" onPress={() => setConfirmDelete(true)} />
              </View>
            </View>
          </>
        )}

        <View style={styles.section}>
          <Text style={styles.h2}>{t('account.legal.title', lang)}</Text>
          <View style={styles.card}>
            <Press accessibilityRole="link" onPress={() => void Linking.openURL('https://seen.creova.one/app-privacy/')} style={styles.action}>
              <Text style={styles.actionText}>{t('account.legal.privacy', lang)}</Text>
            </Press>
            <Press accessibilityRole="link" onPress={() => void Linking.openURL('https://seen.creova.one/app-terms/')} style={styles.action}>
              <Text style={styles.actionText}>{t('account.legal.terms', lang)}</Text>
            </Press>
          </View>
        </View>
      </ScrollView>

      <ConfirmSheet
        visible={confirm?.kind === 'delete'}
        onClose={() => setConfirm(null)}
        title={t('inbox.deleteTitle', lang)}
        body={t('inbox.deleteBody', lang)}
        confirmLabel={t('inbox.deleteConfirm', lang)}
        destructive
        onConfirm={() => confirm && removeNote(confirm.note)}
      />
      <ConfirmSheet
        visible={confirm?.kind === 'block'}
        onClose={() => setConfirm(null)}
        title={t('inbox.blockTitle', lang)}
        body={t('inbox.blockBody', lang)}
        confirmLabel={t('inbox.blockConfirm', lang)}
        destructive
        onConfirm={() => confirm && blockSender(confirm.note)}
      />
      <ConfirmSheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('account.delete.title', lang)}
        body={t('account.delete.body', lang)}
        confirmLabel={t('account.delete.confirm', lang)}
        cancelLabel={t('edit.cancel', lang)}
        destructive
        onConfirm={() => void doDelete()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: gutter, marginBottom: space.lg },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' },
  h1: { color: c.text, fontFamily: font.display, fontSize: 32, marginLeft: space.md },
  h2: { color: c.text, fontSize: 17, fontWeight: '600', marginHorizontal: gutter, marginTop: space.xl },
  note: { color: c.secondary, fontSize: 15, lineHeight: 22, marginHorizontal: gutter, marginTop: space.sm },
  section: { marginTop: space.sm },
  card: { marginHorizontal: gutter, marginTop: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: space.lg },
  cardTitle: { color: c.text, fontSize: 15, fontWeight: '600' },
  cardMeta: { color: c.muted, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', marginTop: space.sm },
  story: { color: c.secondary, fontSize: 13, marginTop: space.xs },
  noteBody: { color: c.text, fontSize: 15, lineHeight: 22, marginTop: space.sm },
  rowActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.lg, marginTop: space.md },
  blockedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  actionText: { color: c.text, fontSize: 14, textDecorationLine: 'underline' },
  prefRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, minHeight: 44, paddingHorizontal: gutter, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: c.border },
  prefLabel: { color: c.text, fontSize: 15, fontWeight: '600' },
  check: { width: 24, height: 24, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  checkOn: { backgroundColor: '#fff', borderColor: '#fff' },
  reasonDesc: { color: c.muted, fontSize: 13, marginTop: 2 },
  notice: { color: c.success, fontSize: 14, marginHorizontal: gutter, marginTop: space.md },
  error: { color: c.error, fontSize: 14, marginHorizontal: gutter, marginTop: space.xl },
});
