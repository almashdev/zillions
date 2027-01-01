import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { ChatTalk } from '@almash/kit/native-app/ChatTalk';
import { useVisitorChat } from '@almash/kit/chat/use-visitor-chat';
import { useFrame } from '../frame';
import { useGo, useShown } from '../nav';
import { CHAT_KEY } from '../session';
import { shop } from '../shop-session';
import { SITE } from '../net-session';
import { H1, P } from '../ui';

// The site's chat bubble as a page. The conversation's secret stays in the phone's own safe; nothing is read while the page or the app is away.
const WHO = 'zillions-visitor';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const keep = { get: () => SecureStore.getItemAsync(CHAT_KEY, opts), set: (t: string | null) => (t ? SecureStore.setItemAsync(CHAT_KEY, t, opts) : SecureStore.deleteItemAsync(CHAT_KEY, opts)).catch(() => undefined) };
const vid = async () => { const have = await AsyncStorage.getItem(WHO); if (have) return have; const v = randomUUID(); await AsyncStorage.setItem(WHO, v); return v; };

/** `/chat?from=/product/...`: the page the customer asks from, so the team and the assistant know what it is about. */
export function Chat({ path }: { path?: string }) {
  const go = useGo(), shown = useShown(), { max } = useFrame();
  const from = new URLSearchParams(path?.split('?')[1]).get('from'), page = from?.startsWith('/') ? from : '/contact';
  const [front, setFront] = useState(AppState.currentState !== 'background');
  useEffect(() => { const s = AppState.addEventListener('change', (a) => setFront(a !== 'background')); return () => s.remove(); }, []);
  const chat = useVisitorChat({ post: shop.chat, keep, vid, page: () => page, open: shown, active: shown && front });
  return <ChatTalk chat={chat} site={SITE} onOpen={go} maxWidth={max} head={<><H1>Chat with us</H1><P quiet>Ask about products, prices, shipping or your order.</P></>} />;
}
