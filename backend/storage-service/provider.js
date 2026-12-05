import {
  S3Client,
  HeadBucketCommand,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const credentials = {
  accessKeyId: process.env.S3_ACCESS_KEY_ID || "skillbridge-local",
  secretAccessKey:
    process.env.S3_SECRET_ACCESS_KEY || "skillbridge-local-secret",
};
const common = {
  region: process.env.S3_REGION || "us-east-1",
  forcePathStyle: process.env.S3_PATH_STYLE !== "false",
  credentials,
};
const endpoint = process.env.S3_ENDPOINT || "http://localhost:9000";
const client = new S3Client({
  ...common,
  endpoint,
  requestChecksumCalculation: "WHEN_REQUIRED",
});
const signer = new S3Client({
  ...common,
  endpoint: process.env.S3_PUBLIC_ENDPOINT || endpoint,
});
const Bucket = process.env.S3_BUCKET || "skillbridge-assets";

export const files = {
  ready: () =>
    client.send(new HeadBucketCommand({ Bucket }), {
      abortSignal: AbortSignal.timeout(2000),
    }),
  upload: (Key, Body, ContentType, filename) =>
    client.send(
      new PutObjectCommand({
        Bucket,
        Key,
        Body,
        ContentType,
        ContentDisposition: `attachment; filename="${filename}"`,
        Metadata: { filename },
      }),
    ),
  metadata: (Key) => client.send(new HeadObjectCommand({ Bucket, Key })),
  download: (Key) => client.send(new GetObjectCommand({ Bucket, Key })),
  remove: (Key) => client.send(new DeleteObjectCommand({ Bucket, Key })),
  signed: (Key) =>
    getSignedUrl(signer, new GetObjectCommand({ Bucket, Key }), {
      expiresIn: 120,
    }),
};
