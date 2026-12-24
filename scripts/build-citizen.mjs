/**
 * Builds src/city/walk/models/citizen.glb, the walker's body, from two CC0 packs by
 * Quaternius (https://quaternius.com), which are not kept in the repository:
 *
 * - Universal Base Characters [Standard]: the body, eyes and eyebrows, and
 *   a hairstyle;
 * - Universal Animation Library [Standard]: the clips, on the same skeleton.
 *
 * Download and unzip both, then:
 *
 *   node scripts/build-citizen.mjs <characters folder> <animations folder>
 *
 * The result is two small binary files, a man (citizen.glb) and a woman
 * (citizen-female.glb), each with a few hairstyles bound to the head bone;
 * only the man's carries clips, only those the game uses, keyframes thinned.
 * Textures are shrunk to WebP.
 */
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { Accessor, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  mergeDocuments,
  meshopt,
  prune,
  resample,
  textureCompress,
  transformMesh,
  unpartition,
} from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import { shrink } from "./shrink-citizen.mjs";

const [charactersDir, animationsDir] = process.argv.slice(2);
if (!charactersDir || !animationsDir) {
  console.error(
    "usage: node scripts/build-citizen.mjs <characters folder> <animations folder>",
  );
  process.exit(1);
}

const CHARS = join(charactersDir, "Base Characters/Godot - UE");
const HAIRS = join(charactersDir, "Hairstyles/Origin at 0/glTF (Godot)");
const CLIPS = join(animationsDir, "Unreal-Godot/UAL1_Standard.glb");
const MODELS = new URL("../src/city/walk/models/", import.meta.url).pathname;

/**
 * The two bodies. The man carries the clips; the woman's file has none, and
 * plays his (the skeletons share bone names) with her hips set lower.
 * Each hairstyle is its own mesh, named after its file; the game shows one.
 */
const BODIES = [
  {
    body: "Superhero_Male_FullBody.gltf",
    hairs: ["Hair_SimpleParted", "Hair_Buzzed", "Hair_Beard"],
    clips: true,
    out: "citizen.glb",
  },
  {
    body: "Superhero_Female_FullBody.gltf",
    hairs: ["Hair_Buns", "Hair_Long"],
    clips: false,
    out: "citizen-female.glb",
  },
];

/** The clips the game plays, by their names in the library. */
const KEEP = new Set([
  "Idle_Loop",
  "Idle_Talking_Loop",
  "Walk_Loop",
  "Jog_Fwd_Loop",
  "Sprint_Loop",
  "Jump_Start",
  "Jump_Loop",
  "Jump_Land",
  "Sitting_Enter",
  "Sitting_Idle_Loop",
  "Sitting_Exit",
  "Sword_Idle",
  "Sword_Attack",
]);

/**
 * Some .gltf files in the pack name textures that are spelled differently on
 * disk (T_Eye_Normal_png.png for T_Eye_Normal.png). Copy the file and what it
 * needs into a scratch folder, pointing each image at a file that exists.
 */
function staged(path) {
  const dir = mkdtempSync(join(tmpdir(), "citizen-"));
  const json = JSON.parse(readFileSync(path, "utf8"));
  const near = [
    dirname(path),
    join(dirname(path), "../Textures"),
    join(dirname(path), "../../Textures"),
  ];
  const find = (name) => {
    for (const d of near) {
      for (const n of [name, name.replace(/_png\.png$/, ".png")]) {
        if (existsSync(join(d, n))) return join(d, n);
      }
    }
    throw new Error(`missing ${name} for ${basename(path)}`);
  };
  for (const b of json.buffers ?? [])
    copyFileSync(join(dirname(path), b.uri), join(dir, b.uri));
  for (const img of json.images ?? []) {
    const from = find(img.uri);
    img.uri = basename(from);
    copyFileSync(from, join(dir, img.uri));
  }
  const out = join(dir, basename(path));
  writeFileSync(out, JSON.stringify(json));
  return out;
}

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

for (const spec of BODIES) await build(spec);

async function build({ body, hairs, clips, out }) {
  const doc = await io.read(staged(join(CHARS, body)));
  const root = doc.getRoot();
  const bodyNodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
  const skin = root.listSkins()[0];
  const head = bodyNodes.get("Head");
  const headJoint = skin.listJoints().indexOf(head);
  const bodyMeshNode = root.listNodes().find((n) => n.getMesh() && n.getSkin());
  const buffer = root.listBuffers()[0];

  // Hair: modelled where it sits on the body, so bake in any transform its
  // node carries, then bind every vertex wholly to the head bone, and it
  // moves with the head.
  for (const name of hairs) {
    const hairDoc = await io.read(staged(join(HAIRS, `${name}.gltf`)));
    const source = hairDoc
      .getRoot()
      .listNodes()
      .find((n) => n.getMesh());
    const matrix = source.getWorldMatrix();
    const map = mergeDocuments(doc, hairDoc);
    const hairMesh = map.get(source.getMesh());
    transformMesh(hairMesh, matrix);
    for (const prim of hairMesh.listPrimitives()) {
      const n = prim.getAttribute("POSITION").getCount();
      const joints = new Uint16Array(n * 4);
      const weights = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        joints[i * 4] = headJoint;
        weights[i * 4] = 1;
      }
      prim.setAttribute(
        "JOINTS_0",
        doc
          .createAccessor()
          .setType(Accessor.Type.VEC4)
          .setArray(joints)
          .setBuffer(buffer),
      );
      prim.setAttribute(
        "WEIGHTS_0",
        doc
          .createAccessor()
          .setType(Accessor.Type.VEC4)
          .setArray(weights)
          .setBuffer(buffer),
      );
    }
    hairMesh.setName(name);
    const hairNode = doc.createNode(name).setMesh(hairMesh).setSkin(skin);
    bodyMeshNode.getParentNode()
      ? bodyMeshNode.getParentNode().addChild(hairNode)
      : root.listScenes()[0].addChild(hairNode);
  }

  // Clips: bring them over, then point each channel at the body's bone of
  // the same name. Root translation is dropped, so the clips never pull the
  // body away from where the game puts it; scale keys are all ones.
  if (clips) {
    const clipDoc = await io.read(CLIPS);
    mergeDocuments(doc, clipDoc);
    for (const anim of root.listAnimations()) {
      if (!KEEP.has(anim.getName())) {
        anim.dispose();
        continue;
      }
      for (const channel of anim.listChannels()) {
        const target = bodyNodes.get(channel.getTargetNode()?.getName() ?? "");
        const path = channel.getTargetPath();
        if (
          !target ||
          path === "scale" ||
          (target.getName() === "root" && path === "translation")
        ) {
          channel.getSampler()?.dispose();
          channel.dispose();
          continue;
        }
        channel.setTargetNode(target);
      }
    }
  }
  // Everything else the packs brought along: their scenes, the mannequin.
  for (const scene of root.listScenes().slice(1)) {
    for (const n of scene.listChildren()) n.traverse((c) => c.dispose());
    scene.dispose();
  }
  root.setDefaultScene(root.listScenes()[0]);

  await MeshoptEncoder.ready;
  await doc.transform(
    resample({ tolerance: 5e-4 }),
    dedup(),
    prune(),
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      resize: [1024, 1024],
      quality: 82,
    }),
    // The packs each came with their own buffer; a .glb holds one.
    unpartition(),
    // Quantize and compress vertices and keyframes alike
    // (EXT_meshopt_compression, which drei's useGLTF decodes).
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  await shrink(doc);

  const path = join(MODELS, out);
  await io.write(path, doc);
  console.log(`wrote ${path}`, {
    meshes: root.listMeshes().map((m) => m.getName()),
    clips: root.listAnimations().map((a) => a.getName()),
    kb: Math.round(readFileSync(path).length / 1024),
  });
}
