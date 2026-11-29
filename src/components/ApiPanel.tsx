import { useState } from 'react';
import { get, ApiError } from 'aws-amplify/api';
import outputs from '../../amplify_outputs.json';
import type { SessionInfo } from '../useSession';

const API_NAME = outputs.custom.API.photovaultRestApi.apiName;

type Result = { path: string; status: number | string; body: unknown };

const ROUTES = [
  { path: 'health', label: 'GET /health', note: 'Public' },
  { path: 'profile', label: 'GET /profile', note: 'Cognito protected' },
  {
    path: 'admin/test-error',
    label: 'GET /admin/test-error',
    note: 'Admins only, throws on purpose',
  },
];

export default function ApiPanel({ session }: { session: SessionInfo }) {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const call = async (path: string) => {
    setBusy(true);
    try {
      const { body, statusCode } = await get({ apiName: API_NAME, path }).response;
      setResult({ path, status: statusCode, body: await body.json() });
    } catch (err) {
      if (err instanceof ApiError && err.response) {
        let parsed: unknown = err.response.body;
        try {
          parsed = JSON.parse(err.response.body ?? '');
        } catch {
          /* keep raw text */
        }
        setResult({ path, status: err.response.statusCode, body: parsed });
      } else {
        setResult({
          path,
          status: 'error',
          body: err instanceof Error ? err.message : String(err),
        });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h2>REST API (API Gateway + Lambda)</h2>
      <p className="muted">
        Requests send your Cognito ID token in the Authorization header. The test-error route makes
        the Lambda fail so the CloudWatch alarm fires.
      </p>
      <div className="route-list">
        {ROUTES.map((r) => (
          <div key={r.path} className="route">
            <button
              onClick={() => void call(r.path)}
              disabled={busy || (r.path.startsWith('admin') && !session.isAdmin)}
            >
              {r.label}
            </button>
            <span className="muted small">{r.note}</span>
          </div>
        ))}
      </div>
      {!session.isAdmin && (
        <p className="muted small">
          Add yourself to the Admins group in Cognito, then press Refresh, to enable the admin
          route.
        </p>
      )}
      {result && (
        <pre className="output">
          {`${result.path} → ${result.status}\n\n${JSON.stringify(result.body, null, 2)}`}
        </pre>
      )}
    </section>
  );
}
