import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { syncPublishedStoriesFromBackend, usePublicStories, getCreators, t } from '../data';
import { useApp } from '../storage';
import { c, font, gutter, radius, space } from '../theme';
import { Chip } from '../ui';
import { StoryCard } from './ForYou';
import { CreatorCard } from './CreatorCard';
import { CollectionRow, useCollections } from './Collections';

export function Explore() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { lang, isFollowing } = useApp();
  const [mode, setMode] = useState<'stories' | 'creators' | 'collections'>('stories');
  const collections = useCollections();
  const all = usePublicStories();
  const topics = useMemo(() => {
    const n = new Map<string, number>();
    all.forEach(s => s.culturalThemes.forEach(t => n.set(t, (n.get(t) ?? 0) + 1)));
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 10);
  }, [all]);
  const [topic, setTopic] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await syncPublishedStoriesFromBackend();
    } finally {
      setRefreshing(false);
    }
  };
  const ql = q.trim().toLowerCase();
  const shown = all.filter(s => {
    if (topic && !s.culturalThemes.includes(topic)) return false;
    if (!ql) return true;
    return JSON.stringify([s.title, s.creator, s.description, s.culturalThemes]).toLowerCase().includes(ql);
  });

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas, paddingTop: insets.top }}>
      <FlatList
        key={mode}
        data={(mode === 'stories' ? shown : mode === 'creators' ? getCreators() : (collections.list ?? [])) as any[]}
        numColumns={mode === 'collections' ? 1 : 2}
        keyExtractor={s => s.id}
        columnWrapperStyle={{ gap: space.md, paddingHorizontal: gutter, marginBottom: space.lg }}
        ListHeaderComponent={
          <View>
            <Text style={styles.h1}>{t('nav.explore', lang)}</Text>
            <View style={styles.seg}>
              {(['stories', 'creators', 'collections'] as const).map(m => (
                <Chip key={m} label={t(m === 'stories' ? 'native.stories' : m === 'creators' ? 'native.creators' : 'native.collections', lang)} selected={mode === m} onPress={() => setMode(m)} />
              ))}
            </View>
            {mode === 'stories' && <TextInput
              value={q}
              onChangeText={setQ}
              placeholder={t('native.searchStories', lang)}
              placeholderTextColor={c.muted}
              accessibilityLabel={t('native.searchStories', lang)}
              style={styles.search}
              returnKeyType="search"
            />}
            {mode === 'stories' && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter, gap: space.sm, marginBottom: space.lg }}>
              {topics.map(t => (
                <Chip key={t} label={t} selected={topic === t} onPress={() => setTopic(topic === t ? null : t)} />
              ))}
            </ScrollView>}
          </View>
        }
        renderItem={({ item }) =>
          mode === 'stories' ? (
            <View style={{ flex: 1 }}>
              <StoryCard story={item} wide onPress={() => nav.navigate('Story', { id: item.id })} />
            </View>
          ) : mode === 'creators' ? (
            <View style={{ flex: 1 }}>
              <CreatorCard creator={item} following={isFollowing(item.id)} lang={lang} onPress={() => nav.navigate('Creator', { id: item.id })} />
            </View>
          ) : (
            <CollectionRow collection={item} saved={collections.saved.includes(item.id)} onPress={() => nav.navigate('CollectionDetail', { id: item.id })} />
          )
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {mode === 'collections' && collections.list === null ? '…' : t(mode === 'collections' ? 'native.collection.empty' : 'native.noMatch', lang)}
          </Text>
        }
        contentContainerStyle={{ paddingBottom: space.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor="#fff" colors={['#fff']} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: c.text, fontFamily: font.display, fontSize: 34, marginHorizontal: gutter, marginTop: space.lg, marginBottom: space.md },
  search: { marginHorizontal: gutter, marginBottom: space.md, minHeight: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, color: c.text, paddingHorizontal: space.lg, fontSize: 15 },
  seg: { flexDirection: 'row', gap: space.sm, marginHorizontal: gutter, marginBottom: space.md },
  empty: { color: c.muted, textAlign: 'center', marginTop: space.xxl },
});
