import { useEffect, useState } from 'react';
import { doc, onSnapshot, type Timestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { AppFeatureConfigDoc } from '../types';

export interface RemoteConversationState {
  conversationEnabled: boolean;
  loading: boolean;
  updatedBy: string | null;
  updatedAt: Timestamp | null;
}

export function useRemoteConversationEnabled(): RemoteConversationState {
  const [state, setState] = useState<RemoteConversationState>({
    conversationEnabled: false,
    loading: true,
    updatedBy: null,
    updatedAt: null,
  });

  useEffect(() => {
    const ref = doc(db, 'appConfig', 'features');
    const unsubscribe = onSnapshot(
      ref,
      (snapshot) => {
        if (!snapshot.exists()) {
          setState({
            conversationEnabled: false,
            loading: false,
            updatedBy: null,
            updatedAt: null,
          });
          return;
        }
        const data = snapshot.data() as Partial<AppFeatureConfigDoc>;
        setState({
          conversationEnabled: Boolean(data.conversationEnabled),
          loading: false,
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : null,
          updatedAt: data.updatedAt ?? null,
        });
      },
      (err) => {
        console.warn('Could not read remote feature flags; keeping Conversation Mode hidden:', err);
        setState((prev) => ({
          ...prev,
          conversationEnabled: false,
          loading: false,
        }));
      },
    );

    return unsubscribe;
  }, []);

  return state;
}
