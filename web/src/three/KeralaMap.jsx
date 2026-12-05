import { useEffect, useMemo, useRef, useState, memo } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CameraControls, Html, Line, QuadraticBezierLine } from "@react-three/drei";
import { useDispatch, useSelector } from "react-redux";
import { actions, selectOpen, selectTeams } from "../store/index.js";
import { buildTerrain, heightAt, outlinePoints, project } from "./geo.js";
import { PRIORITY } from "../lib/priority.js";
import { bus } from "../lib/bus.js";

const MAX = 1600;
const HEIGHT = { P1: 1.35, P2: 0.9, P3: 0.58, P4: 0.36 };
const LABELS = [
  ["Kozhikode", 11.25, 75.78], ["Thrissur", 10.52, 76.21], ["Kochi", 9.93, 76.26], ["Aluva", 10.11, 76.35],
  ["Chengannur", 9.32, 76.61], ["Alappuzha", 9.5, 76.34], ["Pathanamthitta", 9.26, 76.78], ["Thiruvananthapuram", 8.52, 76.94],
];
const expo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function surface(lat, lon, level) {
  return Math.max(heightAt(lat, lon), level, 0.02);
}

// ---------- terrain, dots, coastline ----------
const Terrain = memo(function Terrain() {
  const { terrain, dots } = useMemo(() => buildTerrain(), []);
  const outline = useMemo(() => outlinePoints(0.035), []);
  return (
    <group>
      <mesh geometry={terrain} receiveShadow>
        <meshStandardMaterial vertexColors flatShading roughness={0.92} metalness={0.05} />
      </mesh>
      <points geometry={dots}>
        <pointsMaterial size={0.034} vertexColors transparent opacity={0.55} sizeAttenuation depthWrite={false} />
      </points>
      <Line points={outline} color="#7FA8FF" lineWidth={1.1} transparent opacity={0.55} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.07}>
        <planeGeometry args={[80, 80]} />
        <meshBasicMaterial color="#05070b" />
      </mesh>
    </group>
  );
});

// ---------- flood water ----------
// Water: a basic material with an animated glint pattern injected, so it stays
// compatible with the bloom pass.
function makeWaterMaterial(uniforms) {
  const mat = new THREE.MeshBasicMaterial({ color: "#2f6bff", transparent: true, opacity: 0.2, depthWrite: false });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying vec3 vWPos;")
      .replace("#include <opaque_fragment>", `
        float wa = sin(vWPos.x * 5.3 + uTime * 0.7) * sin(vWPos.z * 4.1 - uTime * 0.55);
        float wb = sin((vWPos.x + vWPos.z) * 9.0 - uTime * 1.1);
        float glint = smoothstep(0.86, 1.0, wa) * 0.6 + smoothstep(0.97, 1.0, wb) * 0.25;
        float fade = 1.0 - smoothstep(9.0, 22.0, length(vWPos.xz));
        outgoingLight *= 0.8 + glint * 1.5;
        diffuseColor.a = clamp((diffuseColor.a + glint * 0.22) * fade, 0.0, 1.0);
        #include <opaque_fragment>`);
  };
  return mat;
}

function Water({ level }) {
  const mesh = useRef();
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const material = useMemo(() => makeWaterMaterial(uniforms), [uniforms]);
  useFrame((state, dt) => {
    if (!mesh.current) return;
    uniforms.uTime.value = reduceMotion ? 0 : state.clock.elapsedTime;
    // ease toward the target level so a surge visibly floods the lowlands
    mesh.current.position.y += (level.current - mesh.current.position.y) * Math.min(1, dt * 1.2);
  });
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} position-y={0.05} renderOrder={2} material={material}>
      <planeGeometry args={[46, 46, 1, 1]} />
    </mesh>
  );
}

// ---------- beacons ----------
// Soft radial sprite for the additive glow layer (stands in for a bloom pass).
let glowTexture = null;
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.18, "rgba(255,255,255,0.55)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.12)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}
const tmp = new THREE.Object3D();
const col = new THREE.Color();

function Beacons({ requests, level, selectedId, onHover, onPick, interactive }) {
  const pillars = useRef();
  const heads = useRef();
  const rings = useRef();
  const glow = useRef();
  const glowGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    return g;
  }, []);
  const born = useRef(new Map());
  const firstLoad = useRef(true);
  const data = useRef([]);

  useEffect(() => {
    const now = performance.now();
    const list = requests.slice(0, MAX);
    const seen = born.current;
    list.forEach((r, i) => {
      if (!seen.has(r.id)) seen.set(r.id, firstLoad.current ? now + (12.9 - r.lat) * 160 + (i % 7) * 20 : now);
    });
    if (list.length) firstLoad.current = false;
    data.current = list.map((r) => {
      const [x, z] = project(r.lat, r.lon);
      const p = r.triage.priority;
      const active = r.status === "assigned" || r.status === "enroute";
      return { id: r.id, x, z, lat: r.lat, lon: r.lon, p, h: HEIGHT[p] * (active ? 0.55 : 1), color: active ? "#7FA8FF" : PRIORITY[p].color, critical: p === "P1" && r.status === "new" };
    });
    for (const m of [pillars.current, heads.current, rings.current]) if (m) m.count = data.current.length;
    data.current.forEach((b, i) => {
      col.set(b.color);
      pillars.current.setColorAt(i, col);
      heads.current.setColorAt(i, col);
      rings.current.setColorAt(i, col);
    });
    for (const m of [pillars.current, heads.current, rings.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    const gc = glowGeo.attributes.color;
    data.current.forEach((b, i) => { col.set(b.color).multiplyScalar(b.critical ? 1 : 0.6); gc.setXYZ(i, col.r, col.g, col.b); });
    gc.needsUpdate = true;
    glowGeo.setDrawRange(0, data.current.length);
  }, [requests, glowGeo]);

  useFrame((state) => {
    const now = performance.now();
    const t = state.clock.elapsedTime;
    const lvl = level.current;
    const list = data.current;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const age = (now - (born.current.get(b.id) || 0)) / 900;
      const grow = age < 0 ? 0 : expo(Math.min(1, age));
      const base = surface(b.lat, b.lon, lvl);
      const sel = b.id === selectedId;
      const h = Math.max(0.0001, b.h * grow * (sel ? 1.35 : 1));
      tmp.position.set(b.x, base, b.z); tmp.rotation.set(0, 0, 0); tmp.scale.set(sel ? 1.6 : 1, h, sel ? 1.6 : 1); tmp.updateMatrix();
      pillars.current.setMatrixAt(i, tmp.matrix);
      const pulse = b.critical && !reduceMotion ? 1 + 0.22 * Math.sin(t * 4 + i) : 1;
      tmp.position.set(b.x, base + h, b.z); tmp.scale.setScalar((sel ? 1.8 : 1) * grow * pulse); tmp.updateMatrix();
      heads.current.setMatrixAt(i, tmp.matrix);
      glowGeo.attributes.position.setXYZ(i, b.x, grow > 0.01 ? base + h : -50, b.z);
      // ground ring: critical pleas breathe, the rest sit still and small
      const phase = reduceMotion ? 0.5 : (t * 0.8 + i * 0.137) % 1;
      const rs = b.critical ? 0.4 + phase * 1.3 : sel ? 1.2 : 0.35;
      tmp.position.set(b.x, base + 0.012, b.z); tmp.rotation.set(-Math.PI / 2, 0, 0); tmp.scale.setScalar(rs * grow); tmp.updateMatrix();
      rings.current.setMatrixAt(i, tmp.matrix);
    }
    pillars.current.instanceMatrix.needsUpdate = true;
    heads.current.instanceMatrix.needsUpdate = true;
    rings.current.instanceMatrix.needsUpdate = true;
    glowGeo.attributes.position.needsUpdate = true;
    if (glow.current) glow.current.material.size = 0.62 + (reduceMotion ? 0 : 0.08 * Math.sin(t * 2.4));
  });

  const pillarGeo = useMemo(() => new THREE.CylinderGeometry(0.022, 0.03, 1, 6).translate(0, 0.5, 0), []);
  const headGeo = useMemo(() => new THREE.SphereGeometry(0.055, 12, 8), []);
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.16, 0.2, 32), []);
  const events = interactive ? {
    onPointerMove: (e) => { e.stopPropagation(); const b = data.current[e.instanceId]; if (b) onHover(b.id); },
    onPointerOut: () => onHover(null),
    onClick: (e) => { e.stopPropagation(); const b = data.current[e.instanceId]; if (b) onPick(b.id); },
  } : {};

  return (
    <group>
      <instancedMesh ref={pillars} args={[pillarGeo, null, MAX]} frustumCulled={false} {...events}>
        <meshBasicMaterial toneMapped={false} transparent opacity={0.9} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[headGeo, null, MAX]} frustumCulled={false} {...events}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[ringGeo, null, MAX]} frustumCulled={false} renderOrder={3}>
        <meshBasicMaterial toneMapped={false} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </instancedMesh>
      <points ref={glow} geometry={glowGeo} frustumCulled={false} renderOrder={5}>
        <pointsMaterial map={getGlowTexture()} size={0.62} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} sizeAttenuation />
      </points>
    </group>
  );
}

// Expanding shock rings where new pleas land (pooled).
function Ripples({ level }) {
  const pool = useRef([]);
  const group = useRef();
  useEffect(() => bus.on("intake", ({ request, merged }) => {
    if (!request || !group.current) return;
    const slot = pool.current.find((s) => s.t > 1) || pool.current[0];
    const [x, z] = project(request.lat, request.lon);
    slot.t = 0; slot.x = x; slot.z = z; slot.lat = request.lat; slot.lon = request.lon;
    slot.mesh.material.color.set(merged ? "#9aa1ab" : PRIORITY[request.triage.priority].color);
  }), []);
  useEffect(() => {
    pool.current = group.current.children.map((mesh) => ({ mesh, t: 2, x: 0, z: 0, lat: 10, lon: 76 }));
  }, []);
  useFrame((_, dt) => {
    for (const s of pool.current) {
      if (s.t > 1) { s.mesh.visible = false; continue; }
      s.t += dt / 1.4;
      const e = expo(Math.min(1, s.t));
      s.mesh.visible = true;
      s.mesh.position.set(s.x, surface(s.lat, s.lon, level.current) + 0.02, s.z);
      s.mesh.scale.setScalar(0.2 + e * 2.4);
      s.mesh.material.opacity = (1 - e) * 0.9;
    }
  });
  return (
    <group ref={group}>
      {Array.from({ length: 28 }, (_, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} visible={false} renderOrder={4}>
          <ringGeometry args={[0.18, 0.22, 40]} />
          <meshBasicMaterial toneMapped={false} transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

// ---------- teams and dispatch arcs ----------
function Arc({ team, req }) {
  const line = useRef();
  const dot = useRef();
  const [sx, sz] = project(team.lat, team.lon);
  const [ex, ez] = project(req.lat, req.lon);
  const start = useMemo(() => new THREE.Vector3(sx, surface(team.lat, team.lon, 0.1) + 0.15, sz), [sx, sz, team.lat, team.lon]);
  const end = useMemo(() => new THREE.Vector3(ex, surface(req.lat, req.lon, 0.1) + 0.1, ez), [ex, ez, req.lat, req.lon]);
  const mid = useMemo(() => new THREE.Vector3((sx + ex) / 2, 0.6 + start.distanceTo(end) * 0.35, (sz + ez) / 2), [sx, ex, sz, ez, start, end]);
  const curve = useMemo(() => new THREE.QuadraticBezierCurve3(start, mid, end), [start, mid, end]);
  const enroute = req.status === "enroute";
  useFrame((state, dt) => {
    if (line.current?.material) line.current.material.dashOffset -= dt * (enroute ? 1.4 : 0.5);
    if (dot.current) {
      const t = enroute ? (state.clock.elapsedTime * 0.18) % 1 : 0.04;
      dot.current.position.copy(curve.getPoint(t));
    }
  });
  return (
    <group>
      <QuadraticBezierLine ref={line} start={start} end={end} mid={mid} color={enroute ? "#7FA8FF" : "#3D7BFF"} lineWidth={1.6} dashed dashScale={6} dashSize={0.6} gapSize={0.4} transparent opacity={0.9} />
      <mesh ref={dot}>
        <sphereGeometry args={[0.06, 12, 8]} />
        <meshBasicMaterial color="#cfe0ff" toneMapped={false} />
      </mesh>
    </group>
  );
}

function Teams({ teams, byId, level }) {
  const geo = useMemo(() => new THREE.OctahedronGeometry(0.09), []);
  return (
    <group>
      {teams.map((t) => {
        const [x, z] = project(t.lat, t.lon);
        const busy = t.status !== "available";
        return (
          <mesh key={t.id} geometry={geo} position={[x, surface(t.lat, t.lon, 0.1) + 0.14, z]}>
            <meshBasicMaterial color={busy ? "#7FA8FF" : "#EDEDED"} toneMapped={false} />
          </mesh>
        );
      })}
      {teams.filter((t) => t.ticket && byId[t.ticket] && byId[t.ticket].status !== "rescued").map((t) => (
        <Arc key={`${t.id}-${t.ticket}`} team={t} req={byId[t.ticket]} level={level} />
      ))}
    </group>
  );
}

// ---------- camera ----------
const HOME = { hero: [-11.5, 7.2, 7.5, 0.8, 0.2, 0.6], command: [-3.2, 14.5, 11.5, 0.4, 0, 0.6] };

function Rig({ variant, flyTo, resetKey }) {
  const controls = useRef();
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const h = HOME[variant];
    controls.current?.setLookAt(...h, false);
    // Hero: push the map toward the right so the headline sits over open sea.
    if (variant === "hero") controls.current?.setFocalOffset(-2.6, 0.4, 0, false);
  }, [variant]);
  useEffect(() => {
    if (!flyTo || !controls.current) return;
    const [x, z] = project(flyTo.lat, flyTo.lon);
    controls.current.setLookAt(x + 2.2, 6.4, z + 6.2, x, 0.2, z, true);
    // The details drawer covers the right of the map: frame the request left of centre.
    controls.current.setFocalOffset(flyTo.offset ?? 1.5, 0, 0, true);
  }, [flyTo]);
  useEffect(() => {
    if (resetKey) { controls.current?.setLookAt(...HOME[variant], true); controls.current?.setFocalOffset(0, 0, 0, true); }
  }, [resetKey, variant]);
  useFrame((_, dt) => {
    if (variant === "hero" && controls.current && !reduceMotion) controls.current.azimuthAngle += dt * 0.035;
  });
  return (
    <CameraControls
      ref={controls}
      camera={camera}
      makeDefault
      minDistance={3}
      maxDistance={26}
      maxPolarAngle={Math.PI * 0.42}
      smoothTime={0.55}
      enabled={variant !== "hero"}
    />
  );
}

// ---------- labels and selection ----------
function Labels({ overlay }) {
  return LABELS.map(([name, lat, lon]) => {
    const [x, z] = project(lat, lon);
    return (
      <Html key={name} portal={overlay} position={[x, surface(lat, lon, 0.1) + 0.05, z]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
        <span className="whitespace-nowrap text-[11px] font-medium text-muted [text-shadow:0_1px_6px_#000]">{name}</span>
      </Html>
    );
  });
}

function Tag({ overlay, req, level, tone = "hover" }) {
  const [x, z] = project(req.lat, req.lon);
  const p = req.triage.priority;
  return (
    <Html portal={overlay} position={[x, surface(req.lat, req.lon, level.current) + HEIGHT[p] * 1.4 + 0.15, z]} center zIndexRange={[20, 10]} style={{ pointerEvents: "none" }}>
      <div className="-translate-y-1/2 whitespace-nowrap rounded-lg border border-line-strong bg-ink-850/95 px-2.5 py-1.5 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.9)]">
        <div className="flex items-center gap-2 text-[12px] font-semibold">
          <span className="size-2 rounded-full" style={{ background: PRIORITY[p].color }} />
          <span className="num">{req.id}</span>
          <span className="font-medium text-muted">{req.place}</span>
        </div>
        {tone === "hover" ? <p className="mt-0.5 max-w-[240px] truncate text-[11px] text-faint">{req.message}</p> : null}
      </div>
    </Html>
  );
}

function SelectionBeam({ req, level }) {
  const ref = useRef();
  useFrame((s) => {
    if (!ref.current) return;
    ref.current.position.y = surface(req.lat, req.lon, level.current);
    ref.current.material.opacity = 0.16 + 0.06 * Math.sin(s.clock.elapsedTime * 3);
  });
  const [x, z] = project(req.lat, req.lon);
  return (
    <mesh ref={ref} position={[x, 0, z]}>
      <cylinderGeometry args={[0.09, 0.09, 6, 16, 1, true]} />
      <meshBasicMaterial color="#7FA8FF" transparent opacity={0.18} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Scene({ variant, overlay, layers, flyTo, resetKey }) {
  const d = useDispatch();
  const open = useSelector(selectOpen);
  const teams = useSelector(selectTeams);
  const byId = useSelector((s) => s.requests.byId);
  const selectedId = useSelector((s) => s.ui.selectedId);
  const [hover, setHover] = useState(null);
  const level = useRef(0.05);
  const gl = useThree((s) => s.gl);

  // Flood layer: rises with open demand (a visual cue, not hydrology).
  const target = layers.water ? 0.05 + Math.min(1, open.length / 520) * 0.3 : -0.2;
  useEffect(() => { level.current = target; }, [target]);
  useEffect(() => { gl.domElement.style.cursor = hover ? "pointer" : "grab"; }, [hover, gl]);

  const interactive = variant === "command";
  const hoverReq = hover && hover !== selectedId ? byId[hover] : null;
  const selReq = selectedId ? byId[selectedId] : null;

  return (
    <>
      <color attach="background" args={["#05070b"]} />
      <fog attach="fog" args={["#05070b", 22, 46]} />
      <hemisphereLight args={["#9fb7ff", "#05070b", 0.55]} />
      <directionalLight position={[-6, 9, 4]} intensity={1.6} color="#dfe8ff" />
      <directionalLight position={[8, 3, -6]} intensity={0.35} color="#3d7bff" />
      <Terrain />
      <Water level={level} />
      <Beacons requests={open} level={level} selectedId={selectedId} interactive={interactive} onHover={setHover} onPick={(id) => { d(actions.ui.select(id)); }} />
      <Ripples level={level} />
      {layers.teams ? <Teams teams={teams} byId={byId} level={level} /> : null}
      {layers.labels && overlay.current ? <Labels overlay={overlay} level={level} /> : null}
      {hoverReq && overlay.current ? <Tag overlay={overlay} req={hoverReq} level={level} /> : null}
      {selReq && selReq.status !== "merged" ? <SelectionBeam req={selReq} level={level} /> : null}
      {selReq && overlay.current ? <Tag overlay={overlay} req={selReq} level={level} tone="selected" /> : null}
      <Rig variant={variant} flyTo={flyTo} resetKey={resetKey} />
    </>
  );
}

// Stable objects: a new camera prop each render makes fiber rebuild the camera.
const CAMERA = Object.fromEntries(Object.entries(HOME).map(([k, h]) => [k, { position: h.slice(0, 3), fov: 38, near: 0.1, far: 80 }]));
const GL = { antialias: true, powerPreference: "high-performance" };

export default function KeralaMap({ variant = "command", layers = { water: true, teams: true, labels: true }, resetKey = 0, className }) {
  const overlay = useRef(null);
  const [ready, setReady] = useState(false);
  const flyTo = useSelector((s) => s.ui.flyTo);
  const selectedId = useSelector((s) => s.ui.selectedId);
  const sel = useSelector((s) => (s.ui.selectedId ? s.requests.byId[s.ui.selectedId] : null));
  const d = useDispatch();
  // Selecting a request (from the queue, palette or map) flies the camera to it.
  const [target, setTarget] = useState(null);
  useEffect(() => {
    if (variant !== "command") return;
    if (flyTo) setTarget(flyTo);
  }, [flyTo, variant]);
  useEffect(() => {
    if (variant === "command" && sel) setTarget({ lat: sel.lat, lon: sel.lon, id: sel.id, at: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, variant]);

  return (
    <div className={className || "relative h-full w-full"}>
      <Canvas
        dpr={[1, 1.75]}
        camera={CAMERA[variant]}
        flat
        gl={GL}
        onCreated={() => setReady(true)}
        onPointerMissed={() => variant === "command" && d(actions.ui.select(null))}
      >
        {ready ? <Scene variant={variant} overlay={overlay} layers={layers} flyTo={target} resetKey={resetKey} /> : null}
      </Canvas>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(3,4,7,0.75))]" aria-hidden />
      <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />
    </div>
  );
}
