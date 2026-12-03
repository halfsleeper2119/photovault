import { useCallback, useEffect, useState } from 'react';
import { fetchAuthSession } from 'aws-amplify/auth';

export type SessionInfo = {
  userId: string;
  email: string;
  groups: string[];
  isAdmin: boolean;
};

/**
 * Reads the signed-in user's email and Cognito groups from fresh tokens.
 * Uses ID token claims instead of fetchUserAttributes(): Google (OAuth) sign-ins get
 * access tokens without the aws.cognito.signin.user.admin scope that API requires.
 */
async function readSession(userId: string): Promise<SessionInfo> {
  // forceRefresh picks up groups added by the Post Confirmation trigger or by an admin.
  const { tokens } = await fetchAuthSession({ forceRefresh: true });
  const email = tokens?.idToken?.payload.email;
  const sub = tokens?.idToken?.payload.sub;
  const raw = tokens?.accessToken.payload['cognito:groups'];
  const groups = Array.isArray(raw) ? raw.map(String) : [];
  return {
    // The token's sub is the ID AppSync stores in each photo's owner field.
    userId: typeof sub === 'string' ? sub : userId,
    email: typeof email === 'string' ? email : '',
    groups,
    isAdmin: groups.includes('Admins'),
  };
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
      .catch((err: unknown) => {
        console.error('Failed to load session', err);
        // Never leave the UI stuck on "Loading session…".
        if (!cancelled) setSession({ userId, email: '', groups: [], isAdmin: false });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const refresh = useCallback(async () => {
    if (userId) setSession(await readSession(userId));
  }, [userId]);

  return { session, refresh };
}
