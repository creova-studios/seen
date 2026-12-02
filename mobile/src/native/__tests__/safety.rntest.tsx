import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NoteSheet, ReportSheet } from '../Safety';
import { AppStateProvider } from '../storage';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const mount = async (ui: React.ReactElement) =>
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppStateProvider>{ui}</AppStateProvider>
    </SafeAreaProvider>,
  );

beforeEach(async () => {
  await AsyncStorage.clear();
  localStorage.clear();
  localStorage.setItem('seenos_users_db', JSON.stringify({ u1: { id: 'u1', name: 'Maya', role: 'viewer' } }));
  localStorage.setItem('seenos_auth_session', JSON.stringify({ userId: 'u1' }));
});

describe('safety sheets', () => {
  it('sends a story report and ends on the confirmation', async () => {
    await mount(<ReportSheet visible onClose={jest.fn()} targetType="story" targetId="story-1" targetTitle="Midnight Resonance" />);
    expect(await screen.findByText('Report this story')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Spam or scam'));
    await fireEvent.press(screen.getByLabelText('Send report'));
    await waitFor(() => expect(screen.getByText('Report sent')).toBeTruthy());
  });

  it('sends a private note to the creator', async () => {
    await mount(<NoteSheet visible onClose={jest.fn()} storyId="story-1" storyTitle="Midnight Resonance" />);
    expect(await screen.findByText('Write a private note')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Your note'), 'This stayed with me.');
    await fireEvent.press(screen.getByLabelText('Send note'));
    await waitFor(() => expect(screen.getByText('Note sent')).toBeTruthy());
  });
});
