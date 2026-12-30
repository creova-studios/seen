import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Privacy } from '../screens/Privacy';
import { PlayerProvider } from '../player';
import { AppStateProvider } from '../storage';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const Stack = createNativeStackNavigator();

const mount = async () =>
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppStateProvider>
        <PlayerProvider>
        <NavigationContainer>
          <Stack.Navigator>
            <Stack.Screen name="Privacy" component={Privacy} />
          </Stack.Navigator>
        </NavigationContainer>
        </PlayerProvider>
      </AppStateProvider>
    </SafeAreaProvider>,
  );

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('seen.native.accounts.v1', JSON.stringify([{ id: 'u1', name: 'Maya', email: 'maya@example.com', passwordHash: 'x' }]));
  await AsyncStorage.setItem('seen.native.v1', JSON.stringify({ userId: 'u1' }));
  localStorage.clear();
  localStorage.setItem('seenos_users_db', JSON.stringify({ u1: { id: 'u1', name: 'Maya', role: 'creator' } }));
  localStorage.setItem('seenos_auth_session', JSON.stringify({ userId: 'u1' }));
  localStorage.setItem('seen.v1.notes', JSON.stringify([
    { id: 'note-1', storyId: 'midnight-resonance', body: 'This stayed with me.', createdAt: '2026-01-01T12:00:00.000Z', senderId: 'reader-1', creatorId: 'creator-of-midnight-resonance' },
  ]));
  localStorage.setItem('seen.v1.blocks.u1', JSON.stringify(['reader-1']));
});

describe('privacy screen', () => {
  it('shows the notes inbox and blocked accounts, and unblocks a reader', async () => {
    await mount();
    expect(await screen.findByText('Notes')).toBeTruthy();
    expect(screen.getByText('Someone who read your story')).toBeTruthy();
    expect(screen.getByText('This stayed with me.')).toBeTruthy();
    expect(screen.getByText('Blocked accounts')).toBeTruthy();
    expect(screen.getByText('Blocked reader 1')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Unblock'));
    await waitFor(() => expect(screen.getByText('No blocked accounts')).toBeTruthy());
    expect(screen.queryByText('Blocked reader 1')).toBeNull();
  });
});
