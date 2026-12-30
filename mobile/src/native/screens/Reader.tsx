import { useNavigation, useRoute } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getChaptersForStory, getLocalizedText, getStoryWorldById, readingStats, sentencesOf, t } from '../data';
import { maybeAskForReview } from '../reviewPrompt';
import { RATES, formatTime, usePlayer } from '../player';
import { narrationFor } from '../narration';
import { recordEngagement } from '../engagement';
import { useApp } from '../storage';
import { useGuest } from '../guest';
import { c, font, gutter, radius, space } from '../theme';
import { Button, Chip, Press } from '../ui';

type ScrollViewHandle = { scrollTo: (o: { y?: number; animated?: boolean }) => void };

const READ_SIZES = {
  s: { fontSize: 17, lineHeight: 27 },
  m: { fontSize: 18, lineHeight: 29 },
  l: { fontSize: 21, lineHeight: 34 },
} as const;

const SIZE_LABELS = { s: 'reader.size.s', m: 'reader.size.m', l: 'reader.size.l' } as const;
const THEME_LABELS = { dark: 'reader.theme.dark', sepia: 'reader.theme.sepia', paper: 'reader.theme.paper' } as const;

const READ_THEMES = {
  dark: {
    bg: c.canvas,
    card: '#1c1c1e',
    border: c.border,
    ink: '#fff',
    soft: 'rgba(255,255,255,0.6)',
    body: 'rgba(255,255,255,0.78)',
    off: 'rgba(255,255,255,0.5)',
    on: '#fff',
    onBg: 'rgba(255,255,255,0.12)',
    swatch: '#000',
  },
  sepia: {
    bg: '#f4ead3',
    card: '#fff8ea',
    border: 'rgba(58,45,28,0.15)',
    ink: '#3a2d1c',
    soft: 'rgba(58,45,28,0.6)',
    body: 'rgba(58,45,28,0.82)',
    off: 'rgba(58,45,28,0.5)',
    on: '#2e2416',
    onBg: 'rgba(150,110,50,0.25)',
    swatch: '#f4ead3',
  },
  paper: {
    bg: '#ffffff',
    card: '#ffffff',
    border: 'rgba(0,0,0,0.1)',
    ink: '#1c1917',
    soft: 'rgba(28,25,23,0.6)',
    body: 'rgba(28,25,23,0.8)',
    off: 'rgba(28,25,23,0.5)',
    on: '#0c0a09',
    onBg: 'rgba(0,0,0,0.08)',
    swatch: '#ffffff',
  },
} as const;

export function Reader() {
  const nav = useNavigation<any>();
  const { id, index } = useRoute<any>().params as { id: string; index?: number };
  const { lang, rememberChapter, readerPrefs, setReaderPrefs, readDays: readLog, chapter: progress } = useApp();
  const [displayOpen, setDisplayOpen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const player = usePlayer();
  const { requireAccount } = useGuest();
  // Guests read chapter 1; going on asks for an account.
  const goTo = (next: number) => (next > i ? requireAccount({ reason: 'continue', subject: story ? getLocalizedText(story.title, lang) : undefined }, () => setI(next)) : setI(next));
  const story = getStoryWorldById(id);
  const chapters = getChaptersForStory(id);
  // No explicit index (deep link, notification): resume where they left off.
  const [i, setI] = useState(() => Math.min(index ?? (progress[id] ?? 0), Math.max(0, chapters.length - 1)));
  const chapter = chapters[i];
  const title = chapter ? getLocalizedText(chapter.title, lang) : '';
  const text = chapter ? getLocalizedText(chapter.text, lang) : '';
  const sentences = useMemo(() => sentencesOf(text), [text]);

  // Load the chapter into the player whenever it changes; narration starts on its own.
  useEffect(() => {
    if (!chapter || !story) return;
    rememberChapter(id, i);
    if (i > 0) recordEngagement('chapter', id);
    if (i === chapters.length - 1) recordEngagement('finish', id);
    player.load(
      {
        storyId: id,
        chapterId: chapter.id,
        title,
        artist: getLocalizedText(story.creator, lang),
        text,
        lang,
        src: narrationFor(chapter.id, lang),
        coverImage: story.coverImage,
      },
      true,
    );
    setPaused(false);
  }, [id, i, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // Leaving the reader pauses narration — there is no mini-player, so audio
  // must not keep going invisibly. Background playback still works while the
  // screen stays mounted (app in background, Story pushed on top).
  const pauseRef = useRef(player.pause);
  pauseRef.current = player.pause;
  useEffect(() => () => pauseRef.current(), []);

  // Follow-along: light the spoken sentence and keep it in view, until the reader scrolls away.
  const scroller = useRef<ScrollViewHandle>(null);
  const [paused, setPaused] = useState(false);
  const [textTop, setTextTop] = useState(0);
  const [textH, setTextH] = useState(1);
  const [viewH, setViewH] = useState(1);
  const playing = player.status === 'playing';
  const lit = playing || player.progress > 0;
  const current = sentences.length ? Math.min(sentences.length - 1, Math.floor(player.progress * sentences.length)) : 0;
  const follow = useCallback(() => {
    const total = Math.max(1, sentences.join(' ').length);
    const before = sentences.slice(0, current).join(' ').length;
    const y = textTop + (before / total) * textH - viewH * 0.35;
    scroller.current?.scrollTo({ y: Math.max(0, y), animated: true });
  }, [sentences, current, textTop, textH, viewH]);
  useEffect(() => {
    if (playing && !paused) follow();
  }, [current, playing, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!chapter || !story) return null;
  const canNext = i < chapters.length - 1;
  const ended = player.status === 'ended';
  const pal = READ_THEMES[readerPrefs.theme];
  const sz = READ_SIZES[readerPrefs.size];

  return (
    <View style={{ flex: 1, backgroundColor: pal.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <Press accessibilityRole="button" accessibilityLabel={t('reader.close', lang)} onPress={() => nav.goBack()} style={styles.round}><Text style={[styles.glyph, { color: pal.ink }]}>⌄</Text></Press>
        <Text style={[styles.topTitle, { color: pal.soft }]} numberOfLines={1}>{getLocalizedText(story.title, lang)}</Text>
        <Press accessibilityRole="button" accessibilityLabel={t('reader.display', lang)} onPress={() => setDisplayOpen(v => !v)} style={styles.round}><Text style={[styles.displayGlyph, { color: pal.ink }]}>Aa</Text></Press>
      </View>

      {displayOpen ? (
        <View style={[styles.displayWrap, { top: insets.top + 56 }]} pointerEvents="box-none">
          <Press style={StyleSheet.absoluteFill} onPress={() => setDisplayOpen(false)} />
          <View style={[styles.displayCard, { backgroundColor: pal.card, borderColor: pal.border }]}>
            <Text style={[styles.displayLabel, { color: pal.soft }]}>{t('reader.size', lang)}</Text>
            <View style={styles.displayRow}>
              {(['s', 'm', 'l'] as const).map(size => (
                <Chip key={size} label={t(SIZE_LABELS[size], lang)} selected={readerPrefs.size === size} onPress={() => setReaderPrefs({ size })} />
              ))}
            </View>
            <Text style={[styles.displayLabel, { color: pal.soft, marginTop: space.md }]}>{t('reader.theme', lang)}</Text>
            <View style={styles.displayRow}>
              {(['dark', 'sepia', 'paper'] as const).map(theme => (
                <Press key={theme} accessibilityRole="button" accessibilityState={{ selected: readerPrefs.theme === theme }} accessibilityLabel={t(THEME_LABELS[theme], lang)} onPress={() => setReaderPrefs({ theme })} style={styles.themePick}>
                  <View style={[styles.swatch, { backgroundColor: READ_THEMES[theme].swatch, borderColor: readerPrefs.theme === theme ? pal.ink : pal.border }, readerPrefs.theme === theme && { borderWidth: 2 }]} />
                  <Text style={{ color: pal.ink, fontSize: 11 }}>{t(THEME_LABELS[theme], lang)}</Text>
                </Press>
              ))}
            </View>
          </View>
        </View>
      ) : null}

      {chaptersOpen ? (
        <View style={[styles.displayWrap, { top: insets.top + 56 }]} pointerEvents="box-none">
          <Press style={StyleSheet.absoluteFill} onPress={() => setChaptersOpen(false)} />
          <View style={[styles.chapterCard, { backgroundColor: pal.card, borderColor: pal.border }]}>
            <ScrollView>
              {chapters.map((ch, k) => (
                <Press
                  key={ch.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: k === i }}
                  onPress={() => { setChaptersOpen(false); goTo(k); }}
                  style={[styles.chapterRow, k === i && { backgroundColor: pal.onBg }]}
                >
                  <Text style={{ color: pal.soft, fontSize: 12, width: 30 }}>{ch.order}.</Text>
                  <Text style={{ color: pal.ink, fontSize: 15, flex: 1 }} numberOfLines={1}>{getLocalizedText(ch.title, lang)}</Text>
                  {k === i ? <Text style={{ color: pal.on, fontSize: 13 }}>✓</Text> : null}
                </Press>
              ))}
            </ScrollView>
          </View>
        </View>
      ) : null}

      <ScrollView
        ref={scroller as never}
        onLayout={(e: LayoutChangeEvent) => setViewH(e.nativeEvent.layout.height)}
        onScrollBeginDrag={() => setPaused(true)}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: space.xxl }}
      >
        <Press accessibilityRole="button" accessibilityLabel={t('reader.chapters', lang)} onPress={() => setChaptersOpen(v => !v)} style={styles.chapterEyebrow}>
          <Text style={[styles.eyebrow, { color: pal.soft }]}>{t('reader.chapterOf', lang, { n: String(chapter.order), total: String(chapters.length) }).toUpperCase()}</Text>
        </Press>
        <Text style={[styles.title, { color: pal.ink }]}>{title}</Text>
        <View onLayout={e => { setTextTop(e.nativeEvent.layout.y); setTextH(e.nativeEvent.layout.height); }}>
          <Text selectable style={[styles.body, sz]}>
            {sentences.map((s, k) => {
              const on = lit && k === current;
              return (
                <Text key={k} style={on ? { color: pal.on, backgroundColor: pal.onBg } : lit ? { color: pal.off } : { color: pal.body }}>
                  {s}
                  {k < sentences.length - 1 ? ' ' : ''}
                </Text>
              );
            })}
          </Text>
        </View>
      </ScrollView>

      {playing && paused ? (
        <View style={styles.followWrap} pointerEvents="box-none">
          <Button label={t('reader.followAlong', lang)} onPress={() => { setPaused(false); follow(); }} />
        </View>
      ) : null}

      <View style={[styles.controls, { paddingBottom: insets.bottom + space.md }]}>
        {ended && canNext ? <Button label={t('reader.nextChapter', lang)} onPress={() => goTo(i + 1)} style={{ marginBottom: space.md }} /> : null}
        {ended && !canNext ? <Button label={t('reader.finish', lang)} onPress={() => { void maybeAskForReview(readingStats(readLog, progress).finished); nav.navigate('Story', { id }); }} style={{ marginBottom: space.md }} /> : null}
        {player.status === 'unavailable' ? <Text style={styles.alert} accessibilityRole="alert">{t('reader.failed', lang)}</Text> : null}
        <Bar progress={player.progress} onSeek={player.seek} label={t('reader.progress', lang)} />
        <View style={styles.times}>
          <Text style={styles.time}>{formatTime(player.elapsed)}</Text>
          <Text style={styles.time}>{player.source === 'voice' ? `≈ ${formatTime(player.duration)}` : formatTime(player.duration)}</Text>
        </View>
        <View style={styles.row}>
          <Press accessibilityRole="button" accessibilityLabel={t('reader.prevChapter', lang)} disabled={i === 0} onPress={() => goTo(i - 1)} style={[styles.small, i === 0 && { opacity: 0.35 }]}><Text style={styles.glyph}>⏮</Text></Press>
          <Press accessibilityRole="button" accessibilityLabel={t('reader.back15', lang)} onPress={() => player.skip(-15)} style={styles.small}><Text style={styles.glyph}>↺15</Text></Press>
          <Press accessibilityRole="button" accessibilityLabel={playing ? t('reader.pause', lang) : t('reader.play', lang)} onPress={player.toggle} style={styles.play}><Text style={styles.playGlyph}>{playing ? '❚❚' : '▶'}</Text></Press>
          <Press accessibilityRole="button" accessibilityLabel={t('reader.fwd15', lang)} onPress={() => player.skip(15)} style={styles.small}><Text style={styles.glyph}>15↻</Text></Press>
          <Press accessibilityRole="button" accessibilityLabel={t('reader.nextChapter', lang)} disabled={!canNext} onPress={() => goTo(i + 1)} style={[styles.small, !canNext && { opacity: 0.35 }]}><Text style={styles.glyph}>⏭</Text></Press>
        </View>
        <View style={styles.meta}>
          <Text style={styles.time}>{player.source === 'recording' ? t('story.aiNarration', lang) : t('story.listenDevice', lang)}</Text>
          <Press accessibilityRole="button" accessibilityLabel={t('reader.speed', lang)} onPress={() => player.setRate(RATES[(RATES.indexOf(player.rate as (typeof RATES)[number]) + 1) % RATES.length])} style={styles.rate}>
            <Text style={styles.time}>{player.rate}×</Text>
          </Press>
        </View>
      </View>
    </View>
  );
}

function Bar({ progress, onSeek, label }: { progress: number; onSeek: (f: number) => void; label: string }) {
  const [w, setW] = useState(1);
  return (
    <Press
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => onSeek(Math.min(1, Math.max(0, progress + (e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05))))}
      onPress={e => onSeek(e.nativeEvent.locationX / w)}
      onLayout={e => setW(e.nativeEvent.layout.width)}
      style={{ height: 24, justifyContent: 'center' }}
    >
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progress * 100}%` }]} />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: gutter, paddingBottom: space.sm },
  topTitle: { color: c.secondary, fontSize: 13, flex: 1, textAlign: 'center' },
  round: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  glyph: { color: c.text, fontSize: 18 },
  eyebrow: { color: c.muted, fontSize: 11, letterSpacing: 2.4, marginTop: space.lg },
  title: { color: c.text, fontFamily: font.display, fontSize: 30, lineHeight: 36, marginTop: space.sm, marginBottom: space.lg },
  body: { fontSize: 18, lineHeight: 29 },
  followWrap: { position: 'absolute', left: 0, right: 0, bottom: 230, alignItems: 'center' },
  displayGlyph: { fontSize: 15, fontWeight: '700' },
  displayWrap: { position: 'absolute', right: gutter, left: gutter, zIndex: 10 },
  displayCard: { borderRadius: radius.md, borderWidth: 1, padding: space.md, maxWidth: 340, alignSelf: 'flex-end' },
  chapterCard: { borderRadius: radius.md, borderWidth: 1, paddingVertical: space.xs, maxHeight: '55%', alignSelf: 'stretch' },
  chapterRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.md },
  chapterEyebrow: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  displayLabel: { fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: space.sm },
  displayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  themePick: { alignItems: 'center', gap: 4, minWidth: 56 },
  swatch: { width: 40, height: 40, borderRadius: radius.sm, borderWidth: 1 },
  controls: { borderTopWidth: 1, borderTopColor: c.border, backgroundColor: 'rgba(0,0,0,0.95)', paddingHorizontal: gutter, paddingTop: space.md },
  alert: { color: c.error, fontSize: 13, marginBottom: space.sm },
  track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  fill: { height: 4, backgroundColor: '#fff' },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: c.muted, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  small: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  play: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  playGlyph: { color: '#000', fontSize: 22, fontWeight: '700' },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  rate: { minHeight: 44, minWidth: 56, alignItems: 'center', justifyContent: 'center' },
});
