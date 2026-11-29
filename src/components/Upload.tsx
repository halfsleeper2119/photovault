import { useState, type FormEvent } from 'react';
import { uploadData } from 'aws-amplify/storage';
import { client } from '../client';
import type { SessionInfo } from '../useSession';

const MAX_BYTES = 5 * 1024 * 1024;

export default function Upload({
  session,
  onUploaded,
}: {
  session: SessionInfo;
  onUploaded: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file) return setError('Choose an image first.');
    if (!file.type.startsWith('image/')) return setError('Only image files are allowed.');
    if (file.size > MAX_BYTES) return setError('Image must be 5 MB or smaller.');

    try {
      setProgress(0);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

      // 1. Upload to S3 under the user's own folder.
      const { path } = await uploadData({
        path: ({ identityId }) => `photos/${identityId}/${Date.now()}-${safeName}`,
        data: file,
        options: {
          contentType: file.type,
          onProgress: ({ transferredBytes, totalBytes }) => {
            if (totalBytes) setProgress(Math.round((transferredBytes / totalBytes) * 100));
          },
        },
      }).result;

      // 2. Save metadata through the GraphQL API (AppSync -> DynamoDB).
      const { errors } = await client.models.Photo.create({
        title: title.trim() || file.name,
        description: description.trim() || undefined,
        imageKey: path,
        uploaderEmail: session.email,
      });
      if (errors?.length) throw new Error(errors.map((x) => x.message).join(', '));

      setFile(null);
      setTitle('');
      setDescription('');
      onUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setProgress(null);
    }
  };

  return (
    <section>
      <h2>Upload a photo</h2>
      <form className="form" onSubmit={(e) => void handleSubmit(e)}>
        <label>
          Image (max 5 MB)
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        {file && (
          <p className="muted small">
            Selected: {file.name} ({Math.round(file.size / 1024)} KB)
          </p>
        )}
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
        </label>
        <label>
          Description
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            rows={3}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={progress !== null}>
          {progress !== null ? `Uploading… ${progress}%` : 'Upload'}
        </button>
      </form>
    </section>
  );
}
