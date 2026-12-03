import { useCallback, useEffect, useState } from 'react';
import { getUrl, remove } from 'aws-amplify/storage';
import { client, type Photo } from '../client';
import type { SessionInfo } from '../useSession';

type PhotoWithUrl = Photo & { url?: string };

/** GraphQL query through AppSync, then short-lived pre-signed S3 URLs for each image. */
async function fetchPhotos(): Promise<PhotoWithUrl[]> {
  const { data, errors } = await client.models.Photo.list({ limit: 100 });
  if (errors?.length) throw new Error(errors.map((e) => e.message).join(', '));

  const sorted = [...data].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  return Promise.all(
    sorted.map(async (p) => {
      try {
        const { url } = await getUrl({ path: p.imageKey, options: { expiresIn: 900 } });
        return { ...p, url: url.toString() };
      } catch {
        return { ...p };
      }
    }),
  );
}

export default function Gallery({ session }: { session: SessionInfo }) {
  const [photos, setPhotos] = useState<PhotoWithUrl[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPhotos(await fetchPhotos());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchPhotos()
      .then((data) => {
        if (!cancelled) setPhotos(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // UI hint only: AppSync and S3 enforce the real permission on delete.
  const canDelete = (p: Photo) =>
    session.isAdmin ||
    (p.owner ?? '').split('::')[0] === session.userId ||
    (session.email !== '' && p.uploaderEmail === session.email);

  const handleDelete = async (p: Photo) => {
    if (!window.confirm(`Delete "${p.title}"?`)) return;
    try {
      await remove({ path: p.imageKey });
      await client.models.Photo.delete({ id: p.id });
      setPhotos((prev) => prev.filter((x) => x.id !== p.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <section>
      <div className="section-head">
        <h2>Gallery</h2>
        <button onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Reload'}
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {!loading && photos.length === 0 && (
        <p className="muted">No photos yet. Upload the first one.</p>
      )}

      <div className="grid">
        {photos.map((p) => (
          <figure key={p.id} className="card">
            {p.url ? (
              <img src={p.url} alt={p.title} loading="lazy" />
            ) : (
              <div className="noimg">No image</div>
            )}
            <figcaption>
              <strong>{p.title}</strong>
              {p.description && <span>{p.description}</span>}
              <span className="muted small">
                {p.uploaderEmail} · {p.createdAt ? new Date(p.createdAt).toLocaleString() : ''}
              </span>
              {canDelete(p) && (
                <button className="link danger" onClick={() => void handleDelete(p)}>
                  Delete
                </button>
              )}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
