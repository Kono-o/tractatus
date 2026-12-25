import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '$env/dynamic/private';

export const publicBase = () => (env.R2_PUBLIC_URL ?? '').replace(/\/+$/, '');

export const storageConfigured = () =>
	Boolean(env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_ACCOUNT_ID && env.R2_BUCKET_NAME && publicBase());

let client: S3Client | undefined;
const s3 = () =>
	(client ??= new S3Client({
		region: 'auto',
		endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
		credentials: { accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY! }
	}));

export async function put(key: string, body: Uint8Array, type: string): Promise<string> {
	await s3().send(
		new PutObjectCommand({
			Bucket: env.R2_BUCKET_NAME,
			Key: key,
			Body: body,
			ContentType: type,
			// Keys are never reused, so a copy is good forever.
			CacheControl: 'public, max-age=31536000, immutable'
		})
	);
	return `${publicBase()}/${key}`;
}

/** Best effort: an orphaned object costs nothing, a failed request costs the reader. */
export async function remove(key: string): Promise<void> {
	await s3()
		.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key }))
		.catch((e) => console.error('avatar cleanup failed', e));
}
