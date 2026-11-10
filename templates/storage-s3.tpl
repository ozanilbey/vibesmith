// Created by create-claude-app for decision pe.uploads=object-storage. See DECISIONS.md.
// Files go to S3-compatible object storage, never to the filesystem or public/. The browser
// uploads straight to a presigned URL; the server only issues the URL after lib/upload-policy.ts
// has approved type and size.
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/lib/env";

const client = new S3Client({
  region: env.S3_REGION,
  credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
});

const UPLOAD_URL_TTL_SECONDS = 300;
const DOWNLOAD_URL_TTL_SECONDS = 900;

/** A presigned PUT URL. The client must send the same Content-Type it was approved for. */
export async function getUploadUrl({ key, contentType }: { key: string; contentType: string }) {
  const command = new PutObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: key,
    ContentType: contentType,
  });
  const url = await getSignedUrl(client, command, { expiresIn: UPLOAD_URL_TTL_SECONDS });
  return { url, key, expiresIn: UPLOAD_URL_TTL_SECONDS };
}

/** A presigned GET URL for a private object. */
export async function getDownloadUrl(key: string) {
  const command = new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key });
  return getSignedUrl(client, command, { expiresIn: DOWNLOAD_URL_TTL_SECONDS });
}

export async function deleteObject(key: string) {
  await client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
}
