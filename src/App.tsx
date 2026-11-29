import { useState } from 'react';
import { Authenticator, useAuthenticator } from '@aws-amplify/ui-react';
import { useSession } from './useSession';
import Gallery from './components/Gallery';
import Upload from './components/Upload';
import ApiPanel from './components/ApiPanel';

type Tab = 'gallery' | 'upload' | 'api';

export default function App() {
  const { authStatus } = useAuthenticator((ctx) => [ctx.authStatus]);

  if (authStatus !== 'authenticated') {
    return (
      <div className="auth-page">
        <h1 className="brand">PhotoVault</h1>
        <p className="muted">Serverless photo sharing on AWS Amplify</p>
        <Authenticator socialProviders={['google']} />
      </div>
    );
  }

  return <SignedInApp />;
}

function SignedInApp() {
  const { user, signOut } = useAuthenticator((ctx) => [ctx.user]);
  const { session, refresh } = useSession(user?.userId);
  const [tab, setTab] = useState<Tab>('gallery');
  const [galleryVersion, setGalleryVersion] = useState(0);

  return (
    <div className="layout">
      <header className="header">
        <h1 className="brand">PhotoVault</h1>
        <div className="user">
          <span>{session?.email}</span>
          {session?.groups.map((g) => (
            <span key={g} className="badge">
              {g}
            </span>
          ))}
          <button
            className="link"
            onClick={() => void refresh()}
            title="Reload groups from Cognito"
          >
            Refresh
          </button>
          <button onClick={signOut}>Sign out</button>
        </div>
      </header>

      <nav className="tabs">
        {(['gallery', 'upload', 'api'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'tab active' : 'tab'} onClick={() => setTab(t)}>
            {t === 'gallery' ? 'Gallery' : t === 'upload' ? 'Upload' : 'REST API'}
          </button>
        ))}
      </nav>

      <main>
        {tab === 'gallery' && session && <Gallery key={galleryVersion} session={session} />}
        {tab === 'upload' && session && (
          <Upload
            session={session}
            onUploaded={() => {
              setGalleryVersion((v) => v + 1);
              setTab('gallery');
            }}
          />
        )}
        {tab === 'api' && session && <ApiPanel session={session} />}
        {!session && <p className="muted">Loading session…</p>}
      </main>

      <footer className="footer muted">
        Cognito · AppSync · API Gateway · Lambda · S3 · CloudWatch · Amplify Hosting
      </footer>
    </div>
  );
}
