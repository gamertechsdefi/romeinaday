/**
 * Takes out of the walkers' bodies whatever the game can do without, since
 * every player downloads them: data nothing refers to, bone positions that
 * never leave the rest pose, and texture detail too fine to see from the
 * street camera. build-citizen.mjs does this last of all; to do it to files
 * already built:
 *
 *   node scripts/shrink-citizen.mjs <file.glb>...
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
} from "@gltf-transform/extensions";
import { dedup, textureCompress } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

export async function shrink(doc) {
  const root = doc.getRoot();

  // The body keeps its own bone positions, so keys that repeat them say
  // nothing.
  for (const anim of root.listAnimations()) {
    for (const channel of anim.listChannels()) {
      if (channel.getTargetPath() !== "translation") continue;
      const rest = channel.getTargetNode().getTranslation();
      const keys = channel.getSampler().getOutput();
      const still = Array.from({ length: keys.getCount() }, (_, i) =>
        keys.getElement(i, []),
      ).every((k) => k.every((v, axis) => Math.abs(v - rest[axis]) < 5e-4));
      if (!still) continue;
      channel.getSampler().dispose();
      channel.dispose();
    }
  }
  await doc.transform(dedup());
  // prune() leaves keyframes whose clips were dropped; take them out here.
  for (const a of root.listAccessors())
    if (a.listParents().every((p) => p === root)) a.dispose();

  // Relief and roughness are smooth: half the size looks the same.
  await doc.transform(
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      slots: /^(normal|metallicRoughness)Texture$/,
      resize: [512, 512],
      quality: 80,
    }),
  );

  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      "meshopt.decoder": MeshoptDecoder,
      "meshopt.encoder": MeshoptEncoder,
    });
  for (const path of process.argv.slice(2)) {
    const before = readFileSync(path).length;
    const doc = await io.read(path);
    await shrink(doc);
    await io.write(path, doc);
    const after = readFileSync(path).length;
    console.log(path, `${before >> 10} KB -> ${after >> 10} KB`);
  }
}
