// Composition: three.js scene (scene.ts) + post chain (ink -> lens DOF -> bloom ->
// NEUTRAL tone map -> grade), word-by-word captions on top. Same look stack as the
// skill's bridge template; pixel parameters scale with output height.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Freeze, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { Scene, FPS, shotAt } from "./scene";
import { InkPass, noInkFallback } from "./ink";
import { LensBlur } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { Captions } from "./Captions";
import WORDS from "./words.json";
import "@fontsource/baloo-2/800.css";

const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const Inner: React.FC<{ frameOverride?: number; qa?: boolean }> = ({ frameOverride, qa }) => {
  const f0 = useCurrentFrame();
  const f = frameOverride ?? f0;
  const { camera, scene } = useThree();
  const world = useMemo(() => new Scene(), []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const post = useMemo(() => (
    <EffectComposer multisampling={4}>
      <primitive object={fx.ink} dispose={null} />
      <primitive object={fx.lens.pre} dispose={null} />
      <primitive object={fx.lens.main} dispose={null} />
      <primitive object={fx.bloom} dispose={null} />
      <primitive object={fx.tone} dispose={null} />
      <primitive object={fx.grade} dispose={null} />
    </EffectComposer>
  ), [fx]);
  const t = f / FPS;
  const cam = camera as THREE.PerspectiveCamera;
  const look = world.update(t, cam, scene);
  noInkFallback(world.root);
  cam.getWorldDirection(fwd);
  fpt.copy(look);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  const shot = shotAt(t);
  fx.lens.cInf = shot.cInf;
  gradeFor(fx.grade, shot.light);
  return (
    <>
      <primitive object={world.root} dispose={null} />
      {!qa && post}
    </>
  );
};

const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;

export const KalapShort: React.FC<{ captions?: boolean; frameOverride?: number; qa?: boolean }> = ({ captions = true, frameOverride, qa }) => (
  <AbsoluteFill style={{ background: "#1c1836" }}>
    <ThreeCanvas width={1080} height={1920} {...(dprOverride() ? { dpr: dprOverride() } : {})}
      gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 42, near: 0.2, far: 400 }}>
      <Inner frameOverride={frameOverride} qa={qa} />
    </ThreeCanvas>
    {captions && <Captions words={WORDS} />}
  </AbsoluteFill>
);

// ---- cover (9:16) ----
const THUMB = { size: 190, ink: "#241726", stroke: 30, fill: "#FFFFFF", hot: "#FFD84A", maxWidth: 980 };
const CoverTitle: React.FC<{ title: string; hot?: string[] }> = ({ title, hot = [] }) => {
  const t = THUMB;
  const hotSet = new Set(hot.map((h) => h.toUpperCase()));
  const lines = title.toUpperCase().split("|").map((l) => l.trim().split(/\s+/));
  const longest = Math.max(...lines.flat().map((w) => w.length));
  const size = Math.round(Math.max(100, Math.min(t.size, t.maxWidth / (longest * 0.75))));
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{
        background: "linear-gradient(to bottom, rgba(20,12,24,.6) 0%, rgba(20,12,24,.28) 30%, rgba(20,12,24,0) 46%)",
      }} />
      <div style={{
        position: "absolute", left: "50%", width: t.maxWidth, transform: "translateX(-50%) rotate(-3deg)",
        top: 170, fontFamily: "'Baloo 2', 'Arial Black', sans-serif", fontWeight: 800,
        fontSize: size, lineHeight: 1.02, textAlign: "center",
      }}>
        {lines.map((ws, li) => (
          <div key={li} style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", columnGap: t.stroke + size * 0.28 }}>
            {ws.map((w, i) => (
              <span key={i} style={{
                color: hotSet.has(w.replace(/[^\p{L}\p{N}.]/gu, "")) ? t.hot : t.fill,
                WebkitTextStroke: `${t.stroke}px ${t.ink}`, paintOrder: "stroke fill",
                textShadow: `0 14px 0 ${t.ink}`,
              }}>{w}</span>
            ))}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const KalapCover: React.FC<{ frame?: number }> = ({ frame = 645 }) => (
  <AbsoluteFill>
    <KalapShort captions={false} frameOverride={frame} />
    <CoverTitle title="KALAP|12.12?!" hot={["12.12"]} />
  </AbsoluteFill>
);
