import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

const ASKED_KEY = 'seen.reviewAsked';
/** Ask for a store rating only after this many finished stories, and only once. */
const MIN_FINISHED = 3;

/**
 * Prompts for an App Store / Play Store review at a genuinely positive moment
 * (finishing a story). The OS additionally rate-limits the prompt itself;
 * the AsyncStorage flag just stops us asking on every finish.
 */
export async function maybeAskForReview(finishedCount: number) {
  if (finishedCount < MIN_FINISHED || __DEV__) return;
  try {
    if (await AsyncStorage.getItem(ASKED_KEY)) return;
    if (!(await StoreReview.isAvailableAsync())) return;
    await AsyncStorage.setItem(ASKED_KEY, '1');
    await StoreReview.requestReview();
  } catch {
    /* review prompt is best-effort */
  }
}
