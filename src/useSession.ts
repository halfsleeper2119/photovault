import { useCallback, useEffect, useState } from 'react';
import { fetchAuthSession, fetchUserAttributes } from 'aws-amplify/auth';

export type SessionInfo = {
  userId: string;
  email: string;
  groups: string[];
  isAdmin: boolean;
};

/** Reads the signed-in user's email and Cognito groups from fresh tokens. */
async function readSession(userId: string): Promise<SessionInfo> {
  // forceRefresh picks up groups added by the Post Confirmation trigger or by an admin.
  const [auth, attrs] = await Promise.all([
    fetchAuthSession({ forceRefresh: true }),
    fetchUserAttributes(),
  ]);
  const raw = auth.tokens?.accessToken.payload['cognito:groups'];
  const groups = Array.isArray(raw) ? raw.map(String) : [];
  return { userId, email: attrs.email ?? '', groups, isAdmin: groups.includes('Admins') };
}

export function useSession(userId: string | undefined) {
  const [session, setSession] = useState<SessionInfo | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    readSession(userId)
      .then((s) => {
        if (!cancelled) setSession(s);
      })
      .catch((err: unknown) => console.error('Failed to load session', err));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const refresh = useCallback(async () => {
    if (userId) setSession(await readSession(userId));
  }, [userId]);

  return { session, refresh };
}
