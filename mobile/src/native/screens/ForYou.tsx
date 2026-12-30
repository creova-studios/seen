import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getChaptersForStory, getCreators, getLocalizedText, storiesPublishedThisWeek, syncPublishedStoriesFromBackend, usePublicStories, storiesForInterests, t, type StoryWorld } from '../data';
import { GuestBanner } from '../GuestBanner';
import { CreatorCard } from './CreatorCard';
import { InterestChips } from '../InterestChips';
import { useGuest } from '../guest';
import { useApp } from '../storage';
import { c, font, gutter, radius, space } from '../theme';
import { Button, Cover, Eyebrow, Press } from '../ui';

export function ForYou() {
  const nav = useNavigation<any>();
  const { lang, interests, setInterests, chapter, purposes, user, creatorIntroSeen, hiddenStories, toggleHiddenStory, isFollowing } = useApp();
  const { requireAccount } = useGuest();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const stories = usePublicStories();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await syncPublishedStoriesFromBackend();
    } finally {
      setRefreshing(false);
    }
  };
  const hero = stories.find(s => s.featured) ?? stories[0];
  const isHidden = (id: string) => hiddenStories.includes(id);
  const hide = (id: string) => toggleHiddenStory(id);
  const picked = storiesForInterests(interests, lang)
    .map(i => stories.find(s => s.id === i.id))
    .filter((s): s is StoryWorld => !!s && !isHidden(s.id))
    .slice(0, 8);
  const open = (s: StoryWorld) => nav.navigate('Story', { id: s.id });
  const inProgress = stories.filter(s => (chapter[s.id] ?? 0) > 0);
  const openContinue = (s: StoryWorld) =>
    requireAccount({ reason: 'continue', subject: getLocalizedText(s.title, lang) }, () => nav.navigate('Reader', { id: s.id, index: Math.min(chapter[s.id] ?? 0, Math.max(0, getChaptersForStory(s.id).length - 1)) }));
  const rails: { title: string; items: StoryWorld[] }[] = [
    { title: t('native.rail.thisWeek', lang), items: storiesPublishedThisWeek(stories) },
    { title: t('native.rail.featured', lang), items: stories.filter(s => s.featured && s.id !== hero?.id) },
    { title: t('native.rail.new', lang), items: stories.filter(s => s.new) },
    { title: t('native.rail.trending', lang), items: stories.filter(s => s.trending) },
  ]
    .map(r => ({ ...r, items: r.items.filter(s => !isHidden(s.id)) }))
    .filter(r => r.items.length > 0);
  const creatorsToFollow = getCreators().filter(cr => !isFollowing(cr.id)).slice(0, 10);
  const wantsToCreate = purposes.includes('share') || purposes.includes('audience');

  return (
    <ScrollView
      style={{ backgroundColor: c.canvas }}
      contentContainerStyle={{ paddingBottom: space.xxl }}
      contentInsetAdjustmentBehavior="never"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor="#fff" colors={['#fff']} />}
    >
      {hero && (
        <View style={{ height: Math.min(520, height * 0.55) }}>
          <Cover uri={hero.coverImage} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(0,0,0,0.75)', 'transparent']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 150 }} />
          <LinearGradient colors={['transparent', 'rgba(0,0,0,0.92)', '#000']} locations={[0, 0.5, 1]} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '65%' }} />
          <View style={{ position: 'absolute', top: insets.top + space.md, left: gutter }}>
            <Text style={styles.brand}>SEEN</Text>
            <Text style={styles.brandSub}>BY CREOVA</Text>
          </View>
          <View style={{ position: 'absolute', bottom: space.xl, left: gutter, right: gutter }}>
            <Eyebrow color="#fff">{t('creator.featured', lang)}</Eyebrow>
            <Text style={styles.heroTitle}>{getLocalizedText(hero.title, lang)}</Text>
            <Text style={styles.meta}>
              {getLocalizedText(hero.creator, lang)} · {hero.chapterCount} {t('native.chapters', lang).toLowerCase()} · {hero.totalDuration}
            </Text>
            <Button label={t('story.start', lang)} icon="▶" onPress={() => open(hero)} style={{ alignSelf: 'flex-start', marginTop: space.lg }} />
          </View>
        </View>
      )}
      <GuestBanner />
      <Text style={styles.h1}>{t('nav.forYou', lang)}</Text>
      <View style={{ marginBottom: space.xl }}>
        <InterestChips selected={interests} onChange={setInterests} lang={lang} />
        {interests.length > 0 && picked.length > 0 && (
          <View style={{ marginTop: space.lg }} accessibilityLabel={t('native.basedOnInterests', lang)}>
            <Text style={styles.h2}>{t('native.basedOnInterests', lang)}</Text>
            <FlatList horizontal data={picked} keyExtractor={s => s.id} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter, gap: space.md }} renderItem={({ item }) => <StoryCard story={item} onPress={() => nav.navigate('Story', { id: item.id })} onHide={() => hide(item.id)} />} />
          </View>
        )}
      </View>
      {wantsToCreate && (
        <View style={styles.createCard}>
          <Text style={styles.createTitle}>{t('native.sharePrompt.title', lang)}</Text>
          <Text style={styles.createBody}>{t('native.sharePrompt.body', lang)}</Text>
          <Button
            label={t('native.sharePrompt.cta', lang)}
            variant="secondary"
            onPress={() => requireAccount({ reason: 'create' }, () => nav.navigate(creatorIntroSeen.includes(user?.id ?? '') ? 'CreateHub' : 'CreateIntro'))}
            style={{ alignSelf: 'flex-start', marginTop: space.md }}
          />
        </View>
      )}
      {inProgress.length > 0 && (
        <View style={{ marginBottom: space.xl }}>
          <Text style={styles.h2}>{t('native.continueReading', lang)}</Text>
          <FlatList
            horizontal
            data={inProgress}
            keyExtractor={s => s.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: gutter, gap: space.md }}
            renderItem={({ item }) => <StoryCard story={item} onPress={() => openContinue(item)} />}
          />
        </View>
      )}
      {rails.map(r => (
        <View key={r.title} style={{ marginBottom: space.xl }}>
          <Text style={styles.h2}>{r.title}</Text>
          <FlatList
            horizontal
            data={r.items}
            keyExtractor={s => s.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: gutter, gap: space.md }}
            renderItem={({ item }) => <StoryCard story={item} onPress={() => open(item)} onHide={() => hide(item.id)} />}
          />
        </View>
      ))}
      {creatorsToFollow.length > 0 && (
        <View style={{ marginBottom: space.xl }}>
          <Text style={styles.h2}>{t('native.rail.creators', lang)}</Text>
          <FlatList
            horizontal
            data={creatorsToFollow}
            keyExtractor={cr => cr.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: gutter, gap: space.md }}
            renderItem={({ item }) => (
              <View style={{ width: 170 }}>
                <CreatorCard creator={item} following={isFollowing(item.id)} lang={lang} onPress={() => nav.navigate('Creator', { id: item.id })} />
              </View>
            )}
          />
        </View>
      )}
    </ScrollView>
  );
}

export function StoryCard({ story, onPress, wide, onHide }: { story: StoryWorld; onPress: () => void; wide?: boolean; onHide?: () => void }) {
  const { lang } = useApp();
  return (
    <Press accessibilityRole="button" accessibilityLabel={getLocalizedText(story.title, lang)} onPress={onPress} style={{ width: wide ? '100%' : 150 }}>
      <View>
        <Cover uri={story.coverImage} style={{ width: '100%', height: wide ? 220 : 200, borderRadius: radius.md, borderWidth: 1, borderColor: c.border }} />
        {onHide && (
          <Press
            accessibilityRole="button"
            accessibilityLabel={`${t('native.notInterested', lang)} — ${getLocalizedText(story.title, lang)}`}
            onPress={onHide}
            hitSlop={8}
            style={styles.hideBtn}
          >
            <Text style={styles.hideGlyph}>–</Text>
          </Press>
        )}
      </View>
      <Text style={styles.cardEyebrow}>{`${t('native.card.story', lang).toUpperCase()} · ${story.totalDuration}`}</Text>
      <Text style={styles.cardTitle} numberOfLines={2}>{getLocalizedText(story.title, lang)}</Text>
      <Text style={styles.cardSub} numberOfLines={1}>{getLocalizedText(story.creator, lang)}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  brand: { color: c.text, fontSize: 18 },
  brandSub: { color: c.secondary, fontSize: 10, letterSpacing: 3 },
  heroTitle: { color: c.text, fontFamily: font.display, fontSize: 34, lineHeight: 40, marginTop: space.sm, maxWidth: 320 },
  meta: { color: c.secondary, fontSize: 13, marginTop: space.sm },
  h1: { color: c.text, fontFamily: font.display, fontSize: 34, marginHorizontal: gutter, marginTop: space.xl, marginBottom: space.lg },
  h2: { color: c.text, fontSize: 17, fontWeight: '600', marginHorizontal: gutter, marginBottom: space.md },
  cardEyebrow: { color: c.muted, fontSize: 10, letterSpacing: 1.4, marginTop: space.sm },
  createCard: { marginHorizontal: gutter, marginBottom: space.xl, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: space.lg },
  createTitle: { color: c.text, fontFamily: font.display, fontSize: 20 },
  createBody: { color: c.secondary, fontSize: 14, lineHeight: 20, marginTop: space.xs },
  cardTitle: { color: c.text, fontSize: 15, fontWeight: '600', marginTop: 4 },
  cardSub: { color: c.secondary, fontSize: 12, marginTop: 2 },
  hideBtn: { position: 'absolute', top: space.sm, right: space.sm, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' },
  hideGlyph: { color: '#fff', fontSize: 18, fontWeight: '600', marginTop: -2 },
});
