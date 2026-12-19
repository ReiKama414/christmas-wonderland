// A single, unified "film" finish laid over the whole 3D room. It hides the raw-CG tells that remain at
// real-time budgets — aliased needle-card edges, hard texture repeats, colour banding, harsh clipped
// highlights — so every element (tree, room, photo ornaments) reads as one picture.
//
// Two effects, because the first one has to sample neighbouring pixels:
//  • SoftDiffusion — edge-aware softening + a light "pro-mist" halation around bright areas (runs first,
//    on the raw render, so its neighbour taps agree with the pixel it is blending).
//  • FilmGrade — after tone mapping: gentle shoulder, lifted blacks, warm shadows / cream highlights,
//    and a fine static-per-frame grain. Alpha is preserved (transparent PNG export keeps its cut-out).
import { forwardRef, useMemo } from 'react';
import { Uniform } from 'three';
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';

const diffusionFrag = /* glsl */ `
uniform float strength;
uniform float radius;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// Defensive: keep the HDR buffer finite and non-negative before blurring, so a single bad sample can never
// smear into a black patch (specular hot spots reach ~300 in this buffer).
vec4 safe(vec4 c) {
  c = vec4(isnan(c.r) || isinf(c.r) ? 0.0 : c.r, isnan(c.g) || isinf(c.g) ? 0.0 : c.g, isnan(c.b) || isinf(c.b) ? 0.0 : c.b, isnan(c.a) ? 1.0 : c.a);
  return clamp(c, 0.0, 64.0);
}
vec4 tap(vec2 uv) { return safe(texture2D(inputBuffer, uv)); }

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec4 base = safe(inputColor);
  if (strength <= 0.0) { outputColor = base; return; }
  vec2 px = texelSize * radius;
  // 3x3 tent around the pixel
  vec4 tent = base * 4.0;
  tent += (tap(uv + vec2(px.x, 0.0)) + tap(uv - vec2(px.x, 0.0)) + tap(uv + vec2(0.0, px.y)) + tap(uv - vec2(0.0, px.y))) * 2.0;
  tent += tap(uv + px) + tap(uv - px) + tap(uv + vec2(px.x, -px.y)) + tap(uv + vec2(-px.x, px.y));
  tent /= 16.0;

  // soften harder where local contrast spikes: that is where jaggies and card edges live
  float edge = smoothstep(0.015, 0.12, abs(luma(base.rgb) - luma(tent.rgb)));
  vec4 soft = mix(base, tent, strength * (0.3 + 0.7 * edge));

  // wide ring for halation (12 taps at two radii)
  vec3 mist = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0471976 + 0.35;
    vec2 d = vec2(cos(a), sin(a)) * texelSize;
    mist += tap(uv + d * 4.0 * radius).rgb;
    mist += tap(uv + d * 9.0 * radius).rgb;
  }
  mist /= 12.0;
  // only the bright part blooms outward, screen-blended so darks keep their depth
  vec3 glow = clamp(mist - 0.55, 0.0, 1.0) * 0.9;
  vec3 c = clamp(soft.rgb, 0.0, 64.0);
  c = c + glow * strength * 0.35 * (1.0 - clamp(c, 0.0, 1.0));
  outputColor = vec4(c, soft.a);
}
`;

const gradeFrag = /* glsl */ `
uniform float strength;
uniform float seed;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  // grade in a perceptual space so small lifts stay small
  vec3 c = pow(clamp(inputColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // soft shoulder: roll off clipped highlights
  c = mix(c, c / (1.0 + 0.18 * c), 0.6 * strength) * (1.0 + 0.1 * strength);
  // lifted, slightly warm blacks and cream highlights
  c = mix(c, c * (1.0 - 0.07) + vec3(0.055, 0.038, 0.012), strength);
  c *= mix(vec3(1.0), mix(vec3(1.035, 1.0, 0.94), vec3(1.0, 0.995, 0.97), l), strength);
  // a touch less saturation unifies procedural colours with photo ornaments
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), 0.07 * strength);
  // fine grain: breaks up banding and texture repeats
  float n = hash(floor(uv * resolution)) - 0.5;
  c += n * 0.032 * strength * (0.6 + 0.4 * (1.0 - l));
  c = pow(clamp(c, 0.0, 1.0), vec3(2.2));
  outputColor = vec4(c, inputColor.a);
}
`;

// Warmth / saturation / exposure in linear HDR. Replaces HueSaturation + BrightnessContrast: chained, those
// pushed one channel of saturated colours (red stars, amber bulbs) below zero, and the sRGB encode turned
// the negative into NaN — solid black patches. Every step here stays >= 0, and exposure is a multiply so
// dark needles are never crushed to pure black.
const tuneFrag = /* glsl */ `
uniform float hue;
uniform float warmth;
uniform float saturation;
uniform float exposure;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, 0.0);
  float ca = cos(hue), sa = sin(hue);
  const vec3 k = vec3(0.57735027);
  c = max(c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca), 0.0);
  // white balance: a hue rotation would also turn reds magenta, so warmth is a channel gain
  c *= vec3(1.0 + 0.05 * warmth, 1.0 + 0.01 * warmth, 1.0 - 0.12 * warmth);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, 1.0 + saturation), 0.0);
  outputColor = vec4(c * exposure, inputColor.a);
}
`;

class ColorTuneEffect extends Effect {
  constructor() {
    super('ColorTune', tuneFrag, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['hue', new Uniform(0)],
        ['warmth', new Uniform(0)],
        ['saturation', new Uniform(0)],
        ['exposure', new Uniform(1)],
      ]),
    });
  }
}

export const ColorTune = forwardRef<ColorTuneEffect, { hue?: number; warmth?: number; saturation: number; exposure: number }>(function ColorTune({ hue = 0, warmth = 0, saturation, exposure }, ref) {
  const effect = useMemo(() => new ColorTuneEffect(), []);
  effect.uniforms.get('hue')!.value = hue;
  effect.uniforms.get('warmth')!.value = warmth;
  effect.uniforms.get('saturation')!.value = saturation;
  effect.uniforms.get('exposure')!.value = exposure;
  return <primitive ref={ref} object={effect} dispose={null} />;
});

class SoftDiffusionEffect extends Effect {
  constructor(strength: number, radius: number) {
    super('SoftDiffusion', diffusionFrag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, Uniform>([
        ['strength', new Uniform(strength)],
        ['radius', new Uniform(radius)],
      ]),
    });
  }
}

class FilmGradeEffect extends Effect {
  constructor(strength: number) {
    super('FilmGrade', gradeFrag, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['strength', new Uniform(strength)],
        ['seed', new Uniform(0)],
      ]),
    });
  }
  update() {
    // new grain each frame (seed stays small to keep sin() precise)
    this.uniforms.get('seed')!.value = Math.random() * 10;
  }
}

export const SoftDiffusion = forwardRef<SoftDiffusionEffect, { strength: number; radius?: number }>(function SoftDiffusion({ strength, radius = 1 }, ref) {
  const effect = useMemo(() => new SoftDiffusionEffect(strength, radius), []);
  effect.uniforms.get('strength')!.value = strength;
  effect.uniforms.get('radius')!.value = radius;
  return <primitive ref={ref} object={effect} dispose={null} />;
});

export const FilmGrade = forwardRef<FilmGradeEffect, { strength: number }>(function FilmGrade({ strength }, ref) {
  const effect = useMemo(() => new FilmGradeEffect(strength), []);
  effect.uniforms.get('strength')!.value = strength;
  return <primitive ref={ref} object={effect} dispose={null} />;
});

/** Default strength of the unified film finish when a document predates the setting. */
export const FILM_DEFAULT = 0.6;
