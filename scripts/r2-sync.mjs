// Fetches every object in the R2 bucket into content/<key>, recreating the
// same layout the PNGs used to have when they were committed directly. Run
// before `hugo build` in CI. Requires R2_ACCOUNT_ID, R2_BUCKET,
// R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in the environment.
//
// Objects under the "videos/" prefix are skipped: those are served directly
// from R2's public URL (see scripts/r2-upload-video.mjs) and never become
// Hugo page resources, so pulling them here would just waste CI time/disk.
// The same applies to "social/" (Instagram/Pinterest images, see
// scripts/r2-upload-social.mjs).
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ListObjectsV2Command, GetObjectCommand } from "@aws-sdk/client-s3";
import { s3, bucket } from "./r2-client.mjs";

const contentDir = path.resolve(import.meta.dirname, "..", "content");
const CONCURRENCY = 8;
const MAX_ATTEMPTS = 4;
const IMAGE_KEY = /\.(png|jpe?g)$/i;

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOne(key) {
    const dest = path.resolve(contentDir, key);
    // Keys come from the bucket; never write outside content/.
    if (!dest.startsWith(contentDir + path.sep)) {
        throw new Error(`Refusing key outside content/: ${key}`);
    }
    await mkdir(path.dirname(dest), { recursive: true });
    for (let attempt = 1; ; attempt++) {
        try {
            const got = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
            await writeFile(dest, await got.Body.transformToByteArray());
            console.log(`fetched ${key}`);
            return;
        } catch (err) {
            if (attempt >= MAX_ATTEMPTS) throw err;
            const delay = 500 * 2 ** (attempt - 1);
            console.warn(`retrying ${key} after error (attempt ${attempt}/${MAX_ATTEMPTS}): ${err.message}`);
            await sleep(delay);
        }
    }
}

async function runPool(keys, limit) {
    let next = 0;
    async function worker() {
        while (next < keys.length) {
            const key = keys[next++];
            await fetchOne(key);
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, keys.length) }, worker));
}

let token;
let count = 0;
do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }));
    const keys = (page.Contents ?? []).map((obj) => obj.Key).filter((key) => !key.startsWith("videos/") && !key.startsWith("social/"));
    // Only images become page resources; anything else in the bucket (Markdown, HTML, scripts)
    // must never land in content/ and change the build.
    for (const key of keys.filter((key) => !IMAGE_KEY.test(key))) console.warn(`skipped ${key} (not an image)`);
    const images = keys.filter((key) => IMAGE_KEY.test(key));
    await runPool(images, CONCURRENCY);
    count += images.length;
    token = page.NextContinuationToken;
} while (token);

console.log(`\nDone: ${count} files synced from R2.`);
