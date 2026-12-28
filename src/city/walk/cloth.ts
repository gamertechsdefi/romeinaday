/**
 * What the figures wear, and their skin, as materials. The cloth has a weave
 * and creases, and its woven bands and roundels are drawn in the shader, so
 * they stay sharp however near one stands. Skin lets a little light through
 * where it turns away from the sun; footwear is painted on the feet.
 */
import {
  type Color,
  DoubleSide,
  MeshStandardMaterial,
  type Vector3,
} from "three";
import { patternTexture, TILT } from "../world/surface";
import type { Head } from "./hair";
import type { Measure } from "./tailor";

/** How a garment is trimmed, as people wore it under Constantine. */
export type Trim =
  | "plain"
  /** Two narrow stripes from the shoulders to the hem (clavi). */
  | "stripes"
  /** Woven roundels at the shoulders and knees (orbiculi), short stripes. */
  | "roundels"
  /** Bands at the neck and the hem. */
  | "bands";
const TRIMS: Trim[] = ["plain", "stripes", "roundels", "bands"];

/** How tall the bodies are, near enough, for the size of the weave. */
const METRES = 1.75;

/**
 * The legs under a cloak or a long skirt: the numbers of the bones of the left and then the
 * right hip, knee and ankle, and where they are at rest.
 */
export type Legs = {
  bones: number[];
  at: Vector3[];
  /** How much a skirt adds to their girth. */
  skirt: number;
};

export function garment(
  cloth: Color,
  trim: Trim,
  dye: Color,
  belt: Color,
  legs?: Legs,
) {
  const m = new MeshStandardMaterial({
    color: cloth,
    vertexColors: true,
    roughness: 0.95,
    side: DoubleSide,
  });
  const uniforms = {
    gWool: { value: patternTexture("wool") },
    gDye: { value: dye.clone() },
    gBelt: { value: belt.clone() },
    gTrim: { value: TRIMS.indexOf(trim) },
    ...(legs && {
      gBones: { value: legs.bones },
      gJoints: { value: legs.at },
      gSkirt: { value: legs.skirt },
    }),
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 aFit;\nvarying vec4 gFit;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ngFit = aFit;",
      );
    // A long skirt goes with the leading leg in front and the trailing one
    // behind, down to the ankles; and the back of a cloak gives way to each leg as it swings behind.
    if (legs)
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <skinning_pars_vertex>",
          `#include <skinning_pars_vertex>
uniform float gBones[6];
uniform vec3 gJoints[6];
uniform float gSkirt;
/** Not when swimming: only legs that are under the body move its skirts. */
float gUp(vec3 hip, vec3 ankle) {
  return smoothstep(0.1, 0.35, hip.y - ankle.y);
}
vec3 gJoint(int i) {
  return (bindMatrixInverse * getBoneMatrix(gBones[i]) * bindMatrix * vec4(gJoints[i], 1.0)).xyz;
}`,
        )
        .replace(
          "#include <skinning_vertex>",
          `#include <skinning_vertex>
if (aFit.w < 0.5 && gSkirt > 0.0 && aFit.y < 0.54) {
  float low = 1.0 - smoothstep(0.42, 0.54, aFit.y);
  float fore = smoothstep(-0.02, 0.05, aFit.z);
  float aft = smoothstep(0.0, 0.07, -aFit.z);
  for (int leg = 0; leg < 2; leg++) {
    vec3 hip = gJoint(leg * 3);
    vec3 knee = gJoint(leg * 3 + 1);
    vec3 ankle = gJoint(leg * 3 + 2);
    bool high = transformed.y > knee.y;
    vec3 a = high ? hip : knee;
    vec3 b = high ? knee : ankle;
    vec3 at = mix(a, b, clamp((a.y - transformed.y) / max(a.y - b.y, 0.05), 0.0, 1.0));
    float aside = (transformed.x - at.x) / 0.2;
    float with = exp(-aside * aside) * low * gUp(hip, ankle);
    float front = at.z + 0.085 - transformed.z;
    front = min(0.5 * (front + sqrt(front * front + 0.0009)), 0.45);
    // The heel reaches further behind than the shin.
    float heel = 0.05 * (1.0 - smoothstep(ankle.y, ankle.y + 0.2, transformed.y));
    float back = transformed.z - (at.z - 0.085 - heel);
    back = min(0.5 * (back + sqrt(back * back + 0.0009)), 0.62);
    transformed.z += (front * fore - back * aft) * with;
  }
  // Astride a horse it parts, and is drawn along each leg to the ankle.
  float astride = smoothstep(0.48, 0.62, abs(gJoint(1).x - gJoint(4).x));
  if (astride > 0.0) {
    float hand = aFit.x > 0.0 ? 1.0 : -1.0;
    int first = hand > 0.0 ? 0 : 3;
    vec3 hip = gJoint(first);
    vec3 knee = gJoint(first + 1);
    vec3 ankle = gJoint(first + 2);
    float along = clamp((0.54 - aFit.y) / 0.47, 0.0, 1.0);
    float down = along * 1.96;
    vec3 at = down < 1.0 ? mix(hip, knee, down) : mix(knee, ankle, down - 1.0);
    vec3 axis = normalize(mix(knee - hip, ankle - knee, smoothstep(0.8, 1.2, down)));
    vec3 off = vec3(aFit.x - hand * 0.055, 0.02, aFit.z + 0.01);
    off -= axis * dot(off, axis);
    at += normalize(off) * mix(0.12, 0.085, along);
    transformed = mix(transformed, at, astride * smoothstep(0.0, 0.3, along));
  }
}
if (aFit.w > 2.95 && aFit.w < 4.2 && aFit.y < 0.6) {
  float low = 1.0 - smoothstep(0.38, 0.6, aFit.y);
  for (int leg = 0; leg < 2; leg++) {
    vec3 hip = gJoint(leg * 3);
    vec3 knee = gJoint(leg * 3 + 1);
    vec3 ankle = gJoint(leg * 3 + 2);
    bool high = transformed.y > knee.y;
    vec3 a = high ? hip : knee;
    vec3 b = high ? knee : ankle;
    vec3 at = mix(a, b, clamp((a.y - transformed.y) / max(a.y - b.y, 0.05), 0.0, 1.0));
    float thick = mix(0.085, 0.13, smoothstep(ankle.y, hip.y, transformed.y)) + gSkirt * low;
    float over = transformed.z - (at.z - thick);
    over = min(0.5 * (over + sqrt(over * over + 0.0016)), 0.4);
    float aside = (transformed.x - at.x) / (0.15 + gSkirt * 1.5);
    transformed.z -= over * exp(-aside * aside) * smoothstep(0.0, 0.3, low) * gUp(hip, ankle);
  }
}`,
        );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec4 gFit;
uniform sampler2D gWool;
uniform vec3 gDye;
uniform vec3 gBelt;
uniform float gTrim;
${TILT}
/** 1 within \`wide\` of the middle of a band. */
float gBand(float off, float wide) {
  float px = fwidth(off) + 1e-5;
  return 1.0 - smoothstep(wide - px, wide + px, abs(off));
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec2 gUv = vec2(gFit.x + gFit.z * 0.8, gFit.y) * ${(METRES / 0.5).toFixed(2)};
vec3 gTex = texture2D(gWool, gUv).rgb;
diffuseColor.rgb *= gTex.b * 2.0;
float gMark = 0.0;
float gLeather = 0.0;
float gGold = step(4.2, gFit.w);
if (gGold > 0.5) {
  diffuseColor.rgb = vec3(0.62, 0.42, 0.13);
} else if (gFit.w > 1.95 && gFit.w < 2.05) {
  gLeather = 1.0;
} else if (gTrim > 0.5) {
  float side = abs(gFit.x);
  if (gFit.w < 0.5) {
    if (gTrim < 1.5) gMark = gBand(side - 0.05, 0.0075);
    else if (gTrim < 2.5) {
      gMark = gBand(side - 0.045, 0.004) * step(0.64, gFit.y);
      vec2 low = vec2(side - 0.066, gFit.y - 0.385);
      vec2 high = vec2(side - 0.083, gFit.y - 0.772);
      float r = min(length(low), length(high));
      gMark = max(gMark, max(gBand(r, 0.017), gBand(r - 0.0245, 0.003)));
      // A pale thread worked through them.
      gMark *= 1.0 - 0.7 * gBand(r - 0.0095, 0.0016);
    } else {
      gMark = max(gBand(gFit.y - 0.345, 0.008), gBand(gFit.y - 0.325, 0.0025));
      gMark = max(gMark, smoothstep(0.822, 0.826, gFit.y));
    }
  } else if (gFit.w < 1.95) {
    gMark = max(gBand(gFit.w - 1.79, 0.05), gBand(gFit.w - 1.64, 0.016));
  } else {
    gMark = gBand(gFit.y - 0.25, 0.007);
  }
}
diffuseColor.rgb = mix(diffuseColor.rgb, gDye * vColor.rgb * gTex.b * 2.0, gMark * 0.92);
diffuseColor.rgb = mix(diffuseColor.rgb, gBelt * vColor.rgb, gLeather);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.6, gLeather), 0.35, gGold);",
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
vec2 gSlope = (gTex.rg * 255.0 - 128.0) / 127.0 * (1.0 - gLeather) * 0.5;
normal = sTilt(-vViewPosition, normal, vec2(dot(gSlope, dFdx(gUv)), dot(gSlope, dFdy(gUv))), faceDirection);`,
      )
      // The nap of the wool catches the light at its edges.
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
float gEdge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
reflectedLight.indirectDiffuse *= 1.0 + 0.7 * gEdge * gEdge * gEdge;`,
      );
  };
  m.customProgramCacheKey = () => (legs ? "cloak" : "garment");
  return m;
}

/**
 * Hair grown lock by lock (hair.ts): strands are drawn along each lock, whose
 * edges and roots the geometry already darkens. Bound and cropped hair keeps
 * the character's own texture instead.
 */
export function locks(color: string) {
  const m = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.68,
    side: DoubleSide,
  });
  // As dark as the texture of the other hair, a light grey, leaves them.
  m.color.set(color).multiplyScalar(0.4);
  m.defines = { ...m.defines, USE_UV: "" };
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
float hAcross = vUv.x * 34.0 + sin(vUv.y * 5.0 + vUv.x * 3.0) * 1.4;
float hFine = clamp(1.6 - fwidth(hAcross), 0.0, 1.0);
diffuseColor.rgb *= 1.0 + 0.34 * hFine * sin(hAcross) + 0.16 * hFine * sin(hAcross * 2.3 + 1.0);`,
    );
  };
  m.customProgramCacheKey = () => "locks";
  return m;
}

/** Brown eyes, made another colour within the iris. */
export function eyes(bare: MeshStandardMaterial, color: Color) {
  const m = bare.clone();
  const uniforms = { eIris: { value: color } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 eIris;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
{
  float lum = dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1));
  float iris = 1.0 - smoothstep(0.1, 0.108, length(vMapUv - 0.5));
  iris *= 1.0 - smoothstep(0.3, 0.5, lum);
  diffuseColor.rgb = mix(diffuseColor.rgb, eIris * lum * 6.0, iris);
}`,
      );
  };
  m.customProgramCacheKey = () => "eyes";
  return m;
}

export type Shoes = "none" | "sandals" | "boots";

/** What a face has been through, 0..1. */
export type Wear = {
  /** Shaved this morning, or some days ago. */
  stubble: number;
  /** Lines on the brow, beside the mouth and under the eyes. */
  age: number;
  /** A child's red cheeks. */
  flush: number;
};

/** What a fighter has on arms and legs, drawn on the body itself. */
export type Guards = {
  /** The arm in a quilted sleeve bound with straps (manica). */
  arm?: "l" | "r";
  /** How high the shin guards come, as a share of height; 0 for none. */
  left?: number;
  right?: number;
  metal?: "bronze" | "iron";
};

/** The skin's shader, with guards and with linen for the body's own shorts. */
function guarded(
  shader: { vertexShader: string; fragmentShader: string },
  uniforms: string,
) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${uniforms}`)
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
kFore = objectNormal.z;`,
    )
    .replace(
      "#include <skinning_vertex>",
      `{
  float sleeve = kSleeve(kAt);
  float shin = kShin(kAt);
  float quilt = abs(sin(abs(kAt.x) * 130.0));
  transformed += objectNormal * kBody.y * (sleeve * (0.0095 + 0.003 * quilt + kBody.z)
    + shin * (0.005 + 0.004 * smoothstep(-0.2, 0.3, objectNormal.z)));
}
#include <skinning_vertex>`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
${uniforms}
float kMetal;`,
    )
    .replace(
      "#include <roughnessmap_fragment>",
      `kMetal = 0.0;
{
  // The body comes in dark shorts: under a loincloth they are linen too.
  float hips = smoothstep(0.36, 0.38, kAt.y) * (1.0 - smoothstep(0.62, 0.64, kAt.y)) * (1.0 - step(0.13, abs(kAt.x)));
  float dark = smoothstep(0.85, 1.1, diffuseColor.b / max(diffuseColor.r, 0.004));
  diffuseColor.rgb = mix(diffuseColor.rgb, kLinen * 0.6, hips * dark);
  float sleeve = kSleeve(kAt);
  if (sleeve > 0.5) {
    float along = abs(kAt.x) * 130.0 / 3.14159;
    float seam = abs(fract(along) - 0.5) * 2.0;
    float strap = step(0.5, fract(along / 3.0)) * step(fract(along / 3.0), 0.68);
    vec3 pad = vec3(0.56, 0.45, 0.3) * (1.0 - 0.55 * smoothstep(0.6, 1.0, seam));
    diffuseColor.rgb = mix(pad, vec3(0.12, 0.06, 0.03), strap);
    kHide = 1.0;
  }
  float shin = kShin(kAt);
  if (shin > 0.5) {
    float plate = smoothstep(-0.3, -0.22, kFore);
    float top = kAt.x > 0.0 ? kGuard.y : kGuard.z;
    float rim = max(1.0 - smoothstep(0.004, 0.006, abs(kAt.y - top + 0.007)), 1.0 - smoothstep(0.004, 0.006, abs(kAt.y - 0.057)));
    vec3 metal = kGuard.w > 0.5 ? vec3(0.42, 0.43, 0.42) : vec3(0.48, 0.24, 0.045);
    float tie = 1.0 - smoothstep(0.004, 0.006, abs(abs(kAt.y - 0.15) - 0.045));
    vec3 pad = mix(vec3(0.5, 0.4, 0.27), vec3(0.1, 0.05, 0.03), tie);
    diffuseColor.rgb = mix(pad, metal * (1.0 - 0.45 * rim), plate);
    kMetal = plate;
    kHide = 1.0;
  }
}
#include <roughnessmap_fragment>`,
    )
    .replace(
      "#include <metalnessmap_fragment>",
      `#include <metalnessmap_fragment>
metalnessFactor = mix(metalnessFactor, 0.7, kMetal);
roughnessFactor = mix(roughnessFactor, 0.36, kMetal);`,
    );
}
const GUARDED = `uniform vec4 kGuard;
uniform vec3 kLinen;
varying float kFore;
float kSleeve(vec3 at) {
  float out_ = at.x * kGuard.x;
  return smoothstep(0.118, 0.13, out_) * (1.0 - smoothstep(0.374, 0.382, out_));
}
float kShin(vec3 at) {
  float top = at.x > 0.0 ? kGuard.y : kGuard.z;
  return smoothstep(0.05, 0.054, at.y) * (1.0 - smoothstep(top - 0.004, top, at.y)) * (1.0 - step(0.2, abs(at.x)));
}`;

/**
 * Skin for a body whose own material is `bare`. The bodies come built like
 * heroes: `slim` draws in the arms, neck and legs to those of people who
 * live on bread.
 */
export function skin(
  bare: MeshStandardMaterial,
  tint: Color,
  shoes: Shoes,
  slim: number,
  measure: Measure,
  head: Head,
  wear: Wear,
  guards?: Guards,
  linen?: Color,
) {
  const m = bare.clone();
  m.color.copy(tint);
  m.normalScale.multiplyScalar(0.55);
  const uniforms = {
    kBody: { value: [measure.base, measure.height, slim] },
    kShoes: { value: shoes === "boots" ? 2 : shoes === "sandals" ? 1 : 0 },
    kHead: { value: [...head.at.toArray(), head.scale] },
    kWear: { value: [wear.stubble, wear.age, wear.flush] },
    kGuard: {
      value: [
        guards?.arm === "r" ? -1 : guards?.arm === "l" ? 1 : 0,
        guards?.left ?? 0,
        guards?.right ?? 0,
        guards?.metal === "iron" ? 1 : 0,
      ],
    },
    kLinen: { value: linen ?? tint },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec3 kBody;\nuniform vec4 kHead;\nvarying vec3 kAt;\nvarying vec3 kFace;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
kAt = vec3(position.x, position.y - kBody.x, position.z) / kBody.y;
kFace = (position - kHead.xyz) / kHead.w;
{
  float out_ = abs(kAt.x);
  float arm = smoothstep(0.09, 0.14, out_) * (1.0 - smoothstep(0.31, 0.37, out_));
  float leg = smoothstep(0.05, 0.12, kAt.y) * (1.0 - smoothstep(0.5, 0.62, kAt.y)) * 0.6;
  float neck = smoothstep(0.8, 0.83, kAt.y) * (1.0 - smoothstep(0.855, 0.88, kAt.y)) * (1.0 - smoothstep(0.07, 0.1, out_)) * 0.7;
  transformed -= objectNormal * kBody.z * kBody.y * max(arm, max(leg, neck));
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 kAt;
varying vec3 kFace;
uniform float kShoes;
uniform vec3 kWear;
float kHide;
/** How near a point is to the line from a to b: 1 on it, 0 at \`wide\`. */
float kLine(vec2 p, vec2 a, vec2 b, float wide) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  return (1.0 - smoothstep(0.0, wide, length(p - a - ab * t))) * sin(3.1416 * (0.12 + 0.76 * t));
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
kHide = 0.0;
if (kFace.y > -0.06) {
  vec3 f = vec3(abs(kFace.x), kFace.yz);
  float front = smoothstep(0.03, 0.07, f.z);
  float jaw = (1.0 - smoothstep(0.036, 0.058, f.y + (0.09 - f.z) * -0.2)) * smoothstep(-0.05, -0.02, f.y) * smoothstep(-0.015, 0.03, f.z);
  jaw *= smoothstep(0.7, 1.25, length(vec2(f.x / 0.026, (f.y - 0.033) / 0.011)));
  float grain = 0.8 + 0.2 * sin(kFace.x * 2300.0) * sin(kFace.y * 2700.0) * clamp(1.0 - fwidth(kFace.y) * 900.0, 0.0, 1.0);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.47, 0.5, 0.54), jaw * kWear.x * grain);
  float line = 0.0;
  if (kWear.y > 0.0) {
    float wave = f.y + 0.0022 * sin(f.x * 90.0) - 0.0015 * f.x;
    float across = abs(fract((wave - 0.128) / 0.0105) - 0.5) * 2.0;
    line = smoothstep(0.45, 1.0, across) * smoothstep(0.133, 0.14, f.y) * (1.0 - smoothstep(0.162, 0.17, f.y)) * (1.0 - smoothstep(0.015, 0.05, f.x)) * 0.38;
    line = max(line, kLine(f.xy, vec2(0.019, 0.063), vec2(0.033, 0.03), 0.008) * 0.6);
    line = max(line, kLine(f.xy, vec2(0.02, 0.083), vec2(0.045, 0.081), 0.006) * 0.55);
    line *= front * kWear.y;
  }
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.58, 0.49, 0.46), line);
  // No shadow about a child's eyes.
  vec2 lid = (f.xy - vec2(0.035, 0.106)) / vec2(0.034, 0.03);
  float fresh = (1.0 - smoothstep(0.45, 1.0, length(lid))) * front * kWear.z * 0.75;
  diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, diffuse * vec3(0.434, 0.202, 0.091)), fresh);
  float rosy = exp(-dot(f.xy - vec2(0.044, 0.062), f.xy - vec2(0.044, 0.062)) / 0.0005) * front;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.16, 0.88, 0.85), rosy * kWear.z);
}
if (kShoes > 0.5 && kAt.y < 0.14) {
  float px = fwidth(kAt.y) + 1e-5;
  if (kShoes > 1.5) {
    kHide = 1.0 - smoothstep(0.1 - px, 0.1 + px, kAt.y);
  } else {
    float along = kAt.z * 62.0 + kAt.y * 25.0;
    float lace = smoothstep(0.52, 0.52 + fwidth(along) * 1.5, abs(fract(along) - 0.5) * 2.0);
    kHide = max(lace * (1.0 - smoothstep(0.046, 0.05, kAt.y)), 1.0 - smoothstep(0.0055, 0.0055 + px, abs(kAt.y - 0.062)));
    kHide = max(kHide, 1.0 - smoothstep(0.008, 0.008 + px, kAt.y));
  }
  float worn = 0.75 + 0.25 * smoothstep(0.0, 0.05, kAt.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.052, 0.027) * worn, kHide);
}`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = mix(max(roughnessFactor, 0.5), 0.62, kHide);",
      )
      // Red where the light fades out over it, and at the edges.
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
{
  float lit = dot(reflectedLight.directDiffuse, vec3(0.4)) / max(dot(diffuseColor.rgb, vec3(0.4)), 0.02);
  float turn = (smoothstep(0.0, 0.12, lit) - smoothstep(0.12, 0.6, lit)) * (1.0 - kHide);
  reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(1.4, 0.98, 0.86), turn);
  float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  reflectedLight.indirectDiffuse *= 1.0 + vec3(0.55, 0.24, 0.14) * edge * edge * (1.0 - kHide);
}`,
      );
    if (linen) guarded(shader, GUARDED);
  };
  m.customProgramCacheKey = () => (linen ? "skin guarded" : "skin");
  return m;
}
