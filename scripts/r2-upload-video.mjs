// Uploads one video file to the R2 media bucket under a "videos/" key, for direct
// public playback via videoBaseURL (see hugo.toml) — never synced into Hugo/content.
// Requires R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
// in the environment.
//
// Usage: node scripts/r2-upload-video.mjs <local-file> <dest-key>
// Example: node scripts/r2-upload-video.mjs "C:\...\2025-02-05...mp4" videos/jupiter/2025-02-05.mp4
import { readFile, stat } from "node:fs/promises";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { s3, mediaBucket, mediaCacheControl } from "./r2-client.mjs";

const [localFile, destKey] = process.argv.slice(2);
if (!localFile || !destKey) {
    console.error("Usage: node scripts/r2-upload-video.mjs <local-file> <dest-key>");
    process.exit(1);
}
if (!destKey.startsWith("videos/")) {
    console.error(`Destination key must start with "videos/" (got "${destKey}")`);
    process.exit(1);
}

const body = await readFile(localFile);

// The moov atom (index) must come before the media data, or the browser has to fetch the end
// of the file before playback can start.
function topLevelAtoms(buf) {
    const atoms = [];
    for (let pos = 0; pos + 8 <= buf.length; ) {
        let size = buf.readUInt32BE(pos);
        const type = buf.toString("latin1", pos + 4, pos + 8);
        if (size === 1) size = Number(buf.readBigUInt64BE(pos + 8));
        else if (size === 0) size = buf.length - pos;
        atoms.push(type);
        if (size < 8) break;
        pos += size;
    }
    return atoms;
}
const atoms = topLevelAtoms(body);
if (atoms.indexOf("moov") < 0 || atoms.indexOf("moov") > atoms.indexOf("mdat")) {
    console.error(`${localFile} is not fast-start (atoms: ${atoms.join(" ")}). Remux it first, without re-encoding:`);
    console.error(`  ffmpeg -i "${localFile}" -c copy -movflags +faststart "<output>.mp4"`);
    process.exit(1);
}
const { size } = await stat(localFile);
await s3.send(new PutObjectCommand({ Bucket: mediaBucket, Key: destKey, Body: body, ContentType: "video/mp4", CacheControl: mediaCacheControl }));
console.log(`uploaded ${destKey} (${(size / 1024 / 1024).toFixed(1)} MB)`);
