import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { savePhotoDraft } from "./photo-save";
import { suggest, parsePhoto } from "./photo";

test("draft retries, isolation, revisions and reuse", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "campaignly-photo-"));
  const url = "file:" + path.join(dir, "test.db").replaceAll("\\", "/");
  const db = new PrismaClient({ datasourceUrl: url });
  t.after(async () => {
    await db.$disconnect();
    await rm(dir, { recursive: true, force: true });
  });
  process.env.MEDIA_LOCAL_DIR = dir;
  process.env.USE_MOCK_S3 = "true";
  await writeFile(path.join(dir, "test.db"), "");
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"],
    { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" },
  );
  for (const id of ["alice", "bob"])
    await db.user.create({
      data: {
        id,
        name: id,
        email: id + "@example.test",
        passwordHash: "unused",
        business: { create: { businessName: id, industry: "Fitness" } },
      },
    });
  await writeFile(
    path.join(dir, "photo.png"),
    await sharp({
      create: { width: 100, height: 80, channels: 3, background: "red" },
    })
      .png()
      .toBuffer(),
  );
  const source = await db.mediaAsset.create({
    data: {
      userId: "alice",
      mediaType: "image",
      filename: "photo.png",
      mimeType: "image/png",
      url: "/uploads/photo.png",
      storageKey: "local:photo.png",
    },
  });
  const input = {
    ...suggest(source.id, "Training", "alice", "#003344"),
    previous: null,
    requestId: crypto.randomUUID(),
  };
  const post = (data: object, owner = "alice") =>
    savePhotoDraft(
      db,
      owner,
      new Request("http://localhost/api/draft-ads", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    );
  assert.equal((await post(input, "bob")).status, 404);
  const first = await post(input);
  const result = await first.json();
  assert.equal(first.status, 200, JSON.stringify(result));
  assert.deepEqual(await (await post(input)).json(), result);
  assert.equal(await db.mediaAsset.count(), 2);
  const update = {
    ...input,
    previous: result.id,
    headline: "Revision",
    requestId: crypto.randomUUID(),
  };
  const second = await (await post(update)).json();
  assert.notEqual(second.id, result.id);
  assert.equal(
    (await post({ ...update, headline: "Conflicting edit" })).status,
    409,
  );
  const old = await db.adCreative.findUniqueOrThrow({
    where: { id: result.id },
  });
  const current = await db.adCreative.findUniqueOrThrow({
    where: { id: second.id },
  });
  assert.equal(old.headline, "Training");
  assert.equal(old.status, "photo_previous");
  assert.equal(current.status, "photo_draft");
  assert.equal(parsePhoto(current.generationMetaJson)?.revision, 2);
  assert.notEqual(
    parsePhoto(current.generationMetaJson)?.mediaId,
    parsePhoto(old.generationMetaJson)?.mediaId,
  );
  assert.equal(
    (await post({ ...input, requestId: crypto.randomUUID() })).status,
    200,
  );
  assert.equal(
    await db.adCreative.count({ where: { status: "photo_draft" } }),
    2,
  );
});
