import { useNavigation, useRoute } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, type Collection } from '@seen/services';
import { getLocalizedText, getStoryWorldById, t, type Language } from '../data';
import { c, font, gutter, radius, space } from '../theme';
import { Button, Cover, Press } from '../ui';
import { useApp } from '../storage';

export interface CollectionsState {
  list: Collection[] | null;
  saved: string[];
  reload: () => void;
}

/** Loads collections and the saved set once; the demo catalogue is derived from real stories. */
export function useCollections(): CollectionsState {
  const [list, setList] = useState<Collection[] | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const reload = useCallback(() => {
    api.collections
      .list()
      .then(async all => {
        setList(all);
        setSaved(await api.collections.listSaved().catch(() => []));
      })
      .catch(() => setList([]));
  }, []);
  useEffect(reload, [reload]);
  return { list, saved, reload };
}

function kindLabel(kind: Collection['kind'], lang: Language): string {
  return t(kind === 'institutional' ? 'native.collection.kind.institutional' : 'native.collection.kind.collection', lang);
}

/** One row in the collections list: cover thumb, kind, title, curator and size. */
export function CollectionRow({ collection, saved, onPress }: { collection: Collection; saved: boolean; onPress: () => void }) {
  const { lang } = useApp();
  const cover = getStoryWorldById(collection.coverStoryId);
  return (
    <Press accessibilityRole="button" accessibilityLabel={collection.title} onPress={onPress} style={styles.row}>
      <Cover uri={cover?.coverImage} style={styles.rowCover} />
      <View style={{ flex: 1 }}>
        <Text style={styles.kind}>{kindLabel(collection.kind, lang)}{saved ? ` · ${t('native.collection.saved', lang)}` : ''}</Text>
        <Text style={styles.rowTitle} numberOfLines={2}>{collection.title}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {t('native.collection.curated', lang, { name: collection.curator })} · {t('native.collection.count', lang, { n: String(collection.storyIds.length) })}
        </Text>
      </View>
    </Press>
  );
}

/** Full collection page: hero cover, curator line, save toggle and its stories. */
export function CollectionDetail() {
  const nav = useNavigation<any>();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const { lang } = useApp();
  const id = (route.params as { id: string }).id;
  const [collection, setCollection] = useState<Collection | null>(null);
  const [saved, setSaved] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([api.collections.get(id), api.collections.listSaved()])
      .then(([c, s]) => {
        if (!live) return;
        setCollection(c);
        setSaved(s.includes(c.id));
      })
      .catch(() => live && setMissing(true));
    return () => {
      live = false;
    };
  }, [id]);

  const toggleSave = async () => {
    if (!collection || busy) return;
    const next = !saved;
    setBusy(true);
    setError(null);
    setSaved(next);
    try {
      await api.collections.setSaved(collection.id, next);
    } catch {
      setSaved(!next);
      setError(t('native.collection.err', lang));
    } finally {
      setBusy(false);
    }
  };

  if (missing) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + space.xl }]}>
        <Text style={styles.empty}>{t('native.collection.missing', lang)}</Text>
        <View style={{ marginTop: space.lg }}><Button label={t('edit.cancel', lang)} variant="secondary" onPress={() => nav.goBack()} /></View>
      </View>
    );
  }
  if (!collection) return <View style={[styles.screen, { backgroundColor: c.canvas }]} />;

  const cover = getStoryWorldById(collection.coverStoryId);
  const stories = collection.storyIds.map(sid => getStoryWorldById(sid)).filter(Boolean) as NonNullable<ReturnType<typeof getStoryWorldById>>[];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: space.xxl }}>
      <View style={{ height: 220 }}>
        <Cover uri={cover?.coverImage} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
        <View style={{ position: 'absolute', top: insets.top + space.sm, left: gutter, right: gutter, flexDirection: 'row', alignItems: 'center' }}>
          <Press accessibilityRole="button" accessibilityLabel={t('edit.cancel', lang)} onPress={() => nav.goBack()} style={styles.back}>
            <Text style={{ color: '#fff', fontSize: 18 }}>←</Text>
          </Press>
        </View>
        <View style={{ position: 'absolute', bottom: space.lg, left: gutter, right: gutter }}>
          <Text style={styles.kindOnImage}>{kindLabel(collection.kind, lang)}</Text>
          <Text style={styles.heroTitle}>{collection.title}</Text>
          <Text style={styles.curator}>{t('native.collection.curated', lang, { name: collection.curator })}</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: gutter, marginTop: space.lg }}>
        <Text style={styles.body}>{collection.description}</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={{ alignSelf: 'flex-start', marginTop: space.md }}>
          <Button label={saved ? t('native.collection.remove', lang) : t('native.collection.save', lang)} variant={saved ? 'secondary' : 'primary'} onPress={() => void toggleSave()} />
        </View>
        <Text style={[styles.h2, { marginTop: space.xl }]}>{t('native.collection.stories', lang)}</Text>
        {stories.map(s => (
          <Press key={s.id} accessibilityRole="button" accessibilityLabel={getLocalizedText(s.title, lang)} onPress={() => nav.navigate('Story', { id: s.id })} style={styles.storyRow}>
            <Cover uri={s.coverImage} style={styles.storyCover} />
            <View style={{ flex: 1 }}>
              <Text style={styles.storyTitle} numberOfLines={2}>{getLocalizedText(s.title, lang)}</Text>
              <Text style={styles.meta} numberOfLines={1}>{getLocalizedText(s.creator, lang)}</Text>
            </View>
          </Press>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.canvas },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: gutter, paddingVertical: space.sm, minHeight: 88 },
  rowCover: { width: 64, height: 88, borderRadius: radius.sm },
  kind: { color: c.muted, fontSize: 10, letterSpacing: 1.6, textTransform: 'uppercase' },
  rowTitle: { color: c.text, fontFamily: font.display, fontSize: 19, marginTop: 2 },
  meta: { color: c.secondary, fontSize: 12, marginTop: 2 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  kindOnImage: { color: 'rgba(255,255,255,0.75)', fontSize: 10, letterSpacing: 1.8, textTransform: 'uppercase' },
  heroTitle: { color: '#fff', fontFamily: font.display, fontSize: 30, lineHeight: 36, marginTop: space.xs },
  curator: { color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: space.xs },
  body: { color: c.secondary, fontSize: 14, lineHeight: 21 },
  error: { color: c.error, fontSize: 13, marginTop: space.sm },
  h2: { color: c.text, fontFamily: font.display, fontSize: 22, marginBottom: space.sm },
  storyRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 76 },
  storyCover: { width: 52, height: 72, borderRadius: radius.sm },
  storyTitle: { color: c.text, fontSize: 15, fontWeight: '600' },
  empty: { color: c.secondary, fontSize: 14, textAlign: 'center', marginTop: space.xl },
});
