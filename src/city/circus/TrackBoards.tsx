"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { adMark, type Board, FRAME, hangAds } from "../artifact/boards";
import { POSTERS } from "../artifact/posters";
import { PLAYER } from "../walk/player";
import { CAR, raceOn } from "./car";
import { fromCircus } from "./place";
import { TEAMS } from "./race";
import { type Results, resultsAt } from "./results";
import {
  FACE,
  PANEL,
  PANEL_Y,
  PANELS,
  RESULTS,
  SIDES,
  TRACK_SLOT,
} from "./track";

/** Pictures are fetched and changed only from this near its walls, metres. */
const NEAR = 40;

/** With nothing booked. */
const BLANKS = [
  POSTERS.colosseum,
  POSTERS.baths,
  POSTERS.swim,
  POSTERS.balloon,
];

const merged = (parts: BufferGeometry[]) => {
  const all = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return all;
};

/** The strip under the results: its middle, and its face. */
const STRIP_Y = RESULTS.y + RESULTS.strip / 2;
const RESULTS_Y = RESULTS.y + RESULTS.strip + RESULTS.h / 2;
const FRONT = RESULTS.z + RESULTS.deep / 2 + 0.06;

/** Something flat on every picture: `w` by `h`, its middle `x`, `y` from the
 * picture's, as a share of its size; `up` metres off it. */
function flat(w: number, h: number, x: number, y: number, up: number) {
  const parts = SIDES.flatMap((side) =>
    PANELS.map((at) =>
      new PlaneGeometry(w * PANEL.w, h * PANEL.h)
        .translate(x * PANEL.w, y * PANEL.h, FACE + up)
        .rotateY(side > 0 ? 0 : Math.PI)
        .translate(at, PANEL_Y + PANEL.h / 2, 0),
    ),
  );
  parts.push(
    new PlaneGeometry(w * RESULTS.w, h * RESULTS.strip).translate(
      RESULTS.x + x * RESULTS.w,
      STRIP_Y + y * RESULTS.strip,
      FRONT + up,
    ),
  );
  return merged(parts);
}

/** The panels' frames: pale, for from the seats the backs of the far ones
 * show over the barrier, and should pass for its stone. */
const PALE = new MeshStandardMaterial({ color: "#d9cbb0", roughness: 0.85 });
const panelFrames = () =>
  merged(
    SIDES.flatMap((side) =>
      PANELS.map((at) =>
        new BoxGeometry(
          PANEL.w + 0.2,
          PANEL.h + 0.2,
          PANEL.out - 0.1,
        ).translate(
          at,
          PANEL_Y + PANEL.h / 2,
          side * (FACE - 0.05 - (PANEL.out - 0.1) / 2),
        ),
      ),
    ),
  );

function stand() {
  const { w, h, strip, x, y, z, foot, deep } = RESULTS;
  const high = h + strip + 0.6;
  const parts: BufferGeometry[] = [
    new BoxGeometry(w + 0.6, high, deep).translate(x, y - 0.3 + high / 2, z),
  ];
  for (const s of [-1, 0, 1])
    parts.push(
      new BoxGeometry(0.7, y - foot, deep).translate(
        x + s * (w / 2 - 1),
        (y + foot) / 2,
        z,
      ),
    );
  return merged(parts);
}

/* ------------------------------------------------------------ the results */

const PX = 1120;
const PY = 440;

function write(g: CanvasRenderingContext2D, r: Results) {
  g.fillStyle = "#241c16";
  g.fillRect(0, 0, PX, PY);
  g.fillStyle = "#f0c55a";
  g.textAlign = "left";
  g.font = "600 66px Georgia, serif";
  g.fillText(r.title, 34, 74, PX - 68);
  g.fillRect(34, 94, PX - 68, 4);
  r.rows.forEach((row, i) => {
    const y = 164 + i * 84;
    g.fillStyle = TEAMS[row.team].color;
    g.fillRect(100, y - 54, 62, 62);
    g.fillStyle = "#f6ecd8";
    g.font = "600 68px Georgia, serif";
    g.textAlign = "left";
    // At the gates nobody is first yet.
    if (r.rows.some((k) => k.note)) g.fillText(`${i + 1}`, 38, y);
    g.fillText(row.name, 190, y, 620);
    g.textAlign = "right";
    g.fillText(row.note, PX - 34, y, 240);
  });
}

/** The boards of the Circus, inside its own group. */
export default function TrackBoards() {
  const made = useMemo(() => {
    const mat = new MeshBasicMaterial({ toneMapped: false });
    const tex = adMark();
    const mark = new Mesh(
      flat(0.058, 0.23, 0.463, 0.34, 0.03),
      new MeshBasicMaterial({ map: tex }),
    );
    mark.visible = false;

    const canvas = document.createElement("canvas");
    canvas.width = PX;
    canvas.height = PY;
    const pen = canvas.getContext("2d");
    const said = new CanvasTexture(canvas);
    said.colorSpace = SRGBColorSpace;
    said.minFilter = LinearMipmapLinearFilter;
    said.anisotropy = 4;
    const results = new Mesh(
      new PlaneGeometry(RESULTS.w, RESULTS.h).translate(
        RESULTS.x,
        RESULTS_Y,
        FRONT,
      ),
      new MeshBasicMaterial({ map: said, toneMapped: false }),
    );

    const root = new Group();
    root.name = "circus-boards";
    root.add(
      new Mesh(panelFrames(), PALE),
      new Mesh(stand(), FRAME),
      new Mesh(flat(1, 1, 0, 0, 0), mat),
      mark,
      results,
    );
    const boards = new Map<string, Board>([
      [TRACK_SLOT.id, { mat, mark, blanks: BLANKS }],
    ]);
    return { root, boards, tex, pen, said, key: "", wait: 0 };
  }, []);
  const ads = useRef<ReturnType<typeof hangAds> | null>(null);

  useEffect(() => {
    const hung = hangAds(made.boards);
    ads.current = hung;
    return () => {
      ads.current = null;
      hung.dispose();
      made.tex.dispose();
      made.said.dispose();
      for (const o of made.root.children as Mesh[]) {
        o.geometry.dispose();
        if (o.material !== FRAME && o.material !== PALE)
          (o.material as MeshBasicMaterial).dispose();
      }
    };
  }, [made]);

  useFrame((_, dt) => {
    if (fromCircus(PLAYER.x, PLAYER.z) > NEAR) return;
    ads.current?.tick(dt);
    made.wait -= dt;
    if (made.wait > 0 || !made.pen) return;
    // Once a second is as often as anyone can read it.
    made.wait = 1;
    const { race, t, mine } = raceOn();
    const now = resultsAt(
      race,
      t,
      mine === null ? null : { team: mine, run: CAR.d.s, home: CAR.home },
    );
    const key = JSON.stringify(now);
    if (key === made.key) return;
    made.key = key;
    write(made.pen, now);
    made.said.needsUpdate = true;
  });

  return <primitive object={made.root} />;
}
