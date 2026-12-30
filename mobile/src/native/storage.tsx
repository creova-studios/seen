import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import './polyfill';
import { hydrateLocalStorage } from './polyfill';
import { dayKey, syncPublishedStoriesFromBackend, type Language } from './data';
import { cancelDeadlineAlerts, syncDeadlineAlerts } from './deadlineAlerts';
import { deleteAccount as deleteLocalAccount, findAccount, signIn as signInLocal, signUp as signUpLocal, type Account, type AccountStore, type Me } from './auth';
import { remoteAuthEnabled, remoteDeleteAccount, remoteSession, remoteSignIn, remoteSignOut, remoteSignUp } from './remoteAuth';

function syncSharedAuthSession(me: Me | null, role: 'viewer' | 'creator' = 'creator') {
  try {
    if (!me) {
      localStorage.removeItem('seenos_auth_session');
      return;
    }
    const rawDb = localStorage.getItem('seenos_users_db');
    const db = rawDb ? (JSON.parse(rawDb) as Record<string, unknown>) : {};
    const existing = db[me.id] as { role?: string } | undefined;
    db[me.id] = { id: me.id, email: me.email, name: me.name, role: existing?.role ?? role };
    localStorage.setItem('seenos_users_db', JSON.stringify(db));
    localStorage.setItem('seenos_auth_session', JSON.stringify({ userId: me.id, accessToken: `tok_mobile_${me.id}` }));
  } catch {
    /* ignore storage errors */
  }
}

/** What the phone remembers: language, saved stories, and where you were in each story. */
interface Persisted {
  lang: Language;
  saved: string[];
  following: string[];
  chapter: Record<string, number>;
  /** The first-run screens are done. */
  onboarded: boolean;
  /** They chose "Explore without an account". */
  guest: boolean;
  userId: string | null;
  interests: string[];
  /** Accounts that have seen the one-time "Become a creator" intro. */
  creatorIntroSeen: string[];
  /** Funding listings they track, and the checklist steps they ticked for each. */
  fundingTracked: string[];
  fundingSteps: Record<string, number[]>;
  /** Reader display preferences: text size and page theme. */
  readerPrefs: { size: 's' | 'm' | 'l'; theme: 'dark' | 'sepia' | 'paper' };
  /** Local days (YYYY-MM-DD) the reader opened a chapter — powers the streak. */
  readDays: string[];
  /** What they said they came for at onboarding (discover/learn/share/audience). */
  purposes: string[];
  /** Stories they marked "not interested" — hidden from For You recommendations, still in Explore. */
  hiddenStories: string[];
}
const KEY = 'seen.native.v1';
const DEFAULT: Persisted = { lang: 'en', saved: [], following: [], chapter: {}, onboarded: false, guest: false, userId: null, interests: [], creatorIntroSeen: [], fundingTracked: [], fundingSteps: {}, readerPrefs: { size: 'm', theme: 'dark' }, readDays: [], purposes: [], hiddenStories: [] };

const ACCOUNTS = 'seen.native.accounts.v1';
const accountStore: AccountStore = {
  load: async () => JSON.parse((await AsyncStorage.getItem(ACCOUNTS)) ?? '[]') as Account[],
  save: async list => AsyncStorage.setItem(ACCOUNTS, JSON.stringify(list)),
};
const sha = (text: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);

/**
 * Deletes the account and everything SEEN kept for it on this phone: the credential record, the shared
 * auth session, reports and notes tied to the user id, their drafts and stories, and the per-device
 * reading/follow state. Mirrors what the website's delete does on its own storage.
 */
function scrubDeletedAccount(userId: string) {
  try {
    localStorage.removeItem('seenos_auth_session');
    const dbRaw = localStorage.getItem('seenos_users_db');
    if (dbRaw) {
      const db = JSON.parse(dbRaw) as Record<string, { id?: string }>;
      localStorage.setItem('seenos_users_db', JSON.stringify(Object.fromEntries(Object.entries(db).filter(([k, u]) => k !== userId && u?.id !== userId))));
    }
    for (const key of [
      'seenos_content_reports',
      'seenos_notification_prefs',
      'seenos_story_state',
      'seenos_user_bookmarks',
      'seenos_user_progress',
      'seenos_user_stories',
      'seenos_creator_drafts',
      'seen.v1.notifications',
      'seen.v1.following',
      'seen.v1.savedCollections',
      'seen.v1.applications',
      'seen.v1.notes',
      'seen.v1.blocked-senders',
      `seen.v1.blocks.${userId}`,
    ]) localStorage.removeItem(key);
  } catch {
    /* storage unavailable: the account record is still removed below */
  }
}

interface AppState extends Persisted {
  ready: boolean;
  user: Me | null;
  signUp: (i: { name: string; email: string; password: string }) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
  deleteAccount: () => Promise<void>;
  enterGuest: () => void;
  setInterests: (topics: string[]) => void;
  markCreatorIntroSeen: (userId: string) => void;
  toggleFundingTracked: (id: string) => void;
  toggleFundingStep: (id: string, step: number) => void;
  setLang: (l: Language) => void;
  toggleSaved: (storyId: string) => void;
  isSaved: (storyId: string) => boolean;
  toggleFollow: (creatorId: string) => void;
  isFollowing: (creatorId: string) => boolean;
  rememberChapter: (storyId: string, index: number) => void;
  setReaderPrefs: (p: Partial<Persisted['readerPrefs']>) => void;
  setPurposes: (purposes: string[]) => void;
  toggleHiddenStory: (storyId: string) => void;
  isHiddenStory: (storyId: string) => boolean;
}

const Ctx = createContext<AppState | null>(null);
export const useApp = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside <AppStateProvider>');
  return v;
};

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Persisted>(DEFAULT);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Me | null>(null);

  useEffect(() => {
    hydrateLocalStorage()
      .then(() => AsyncStorage.getItem(KEY))
      .then(async raw => {
        const saved = raw ? { ...DEFAULT, ...(JSON.parse(raw) as Partial<Persisted>) } : DEFAULT;
        setData(saved);
        if (remoteAuthEnabled()) {
          try {
            const me = await remoteSession();
            setUser(me);
            syncSharedAuthSession(me);
          } catch {
            setUser(null);
          }
        } else if (saved.userId) {
          const found = await findAccount(accountStore, saved.userId);
          setUser(found);
          syncSharedAuthSession(found);
        }
        void syncPublishedStoriesFromBackend();
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  // Keep the on-device funding-deadline reminders in step with what the user tracks.
  useEffect(() => {
    if (ready) void syncDeadlineAlerts(data.fundingTracked, data.lang);
  }, [ready, data.fundingTracked, data.lang]);

  const update = useCallback((fn: (p: Persisted) => Persisted) => {
    setData(prev => {
      const next = fn(prev);
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<AppState>(
    () => ({
      ...data,
      ready,
      user,
      signUp: async input => {
        if (remoteAuthEnabled()) {
          const me = await remoteSignUp(input);
          setUser(me);
          syncSharedAuthSession(me);
          update(p => ({ ...p, userId: me.id, onboarded: true, guest: false }));
          return;
        }
        const me = await signUpLocal(accountStore, sha, input, () => Crypto.randomUUID());
        setUser(me);
        syncSharedAuthSession(me);
        update(p => ({ ...p, userId: me.id, onboarded: true, guest: false }));
      },
      signIn: async (email, password) => {
        if (remoteAuthEnabled()) {
          const me = await remoteSignIn(email, password);
          setUser(me);
          syncSharedAuthSession(me);
          update(p => ({ ...p, userId: me.id, onboarded: true, guest: false }));
          return;
        }
        const me = await signInLocal(accountStore, sha, email, password);
        setUser(me);
        syncSharedAuthSession(me);
        update(p => ({ ...p, userId: me.id, onboarded: true, guest: false }));
      },
      signOut: () => {
        if (remoteAuthEnabled()) void remoteSignOut().catch(() => {});
        setUser(null);
        syncSharedAuthSession(null);
        update(p => ({ ...p, userId: null, guest: true }));
      },
      deleteAccount: async () => {
        void cancelDeadlineAlerts();
        if (remoteAuthEnabled()) {
          await remoteDeleteAccount();
          const id = user?.id;
          if (id) scrubDeletedAccount(id);
          setUser(null);
          syncSharedAuthSession(null);
          update(p => ({ ...DEFAULT, lang: p.lang, readerPrefs: p.readerPrefs, readDays: p.readDays, onboarded: true, guest: true, userId: null }));
          return;
        }
        const id = user?.id;
        if (!id) return;
        await deleteLocalAccount(accountStore, id);
        scrubDeletedAccount(id);
        setUser(null);
        syncSharedAuthSession(null);
        update(p => ({ ...DEFAULT, lang: p.lang, readerPrefs: p.readerPrefs, readDays: p.readDays, onboarded: true, guest: true, userId: null }));
      },
      enterGuest: () => update(p => ({ ...p, onboarded: true, guest: true })),
      setInterests: interests => update(p => ({ ...p, interests })),
      markCreatorIntroSeen: id => update(p => (p.creatorIntroSeen.includes(id) ? p : { ...p, creatorIntroSeen: [...p.creatorIntroSeen, id] })),
      toggleFundingTracked: id => update(p => ({ ...p, fundingTracked: p.fundingTracked.includes(id) ? p.fundingTracked.filter(x => x !== id) : [...p.fundingTracked, id] })),
      toggleFundingStep: (id, step) =>
        update(p => {
          const done = p.fundingSteps[id] ?? [];
          return { ...p, fundingSteps: { ...p.fundingSteps, [id]: done.includes(step) ? done.filter(x => x !== step) : [...done, step] } };
        }),
      setLang: lang => update(p => ({ ...p, lang })),
      toggleSaved: id => update(p => ({ ...p, saved: p.saved.includes(id) ? p.saved.filter(x => x !== id) : [...p.saved, id] })),
      isSaved: id => data.saved.includes(id),
      toggleFollow: id => update(p => ({ ...p, following: p.following.includes(id) ? p.following.filter(x => x !== id) : [...p.following, id] })),
      isFollowing: id => data.following.includes(id),
      rememberChapter: (id, index) =>
        update(p => {
          const today = dayKey(new Date());
          const readDays = p.readDays.includes(today) ? p.readDays : [...p.readDays, today].slice(-500);
          return { ...p, chapter: { ...p.chapter, [id]: index }, readDays };
        }),
      setReaderPrefs: p => update(prev => ({ ...prev, readerPrefs: { ...prev.readerPrefs, ...p } })),
      setPurposes: purposes => update(p => ({ ...p, purposes })),
      toggleHiddenStory: id => update(p => ({ ...p, hiddenStories: p.hiddenStories.includes(id) ? p.hiddenStories.filter(x => x !== id) : [...p.hiddenStories, id] })),
      isHiddenStory: id => data.hiddenStories.includes(id),
    }),
    [data, ready, user, update],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
