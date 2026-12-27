"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  TIMELINE_SECONDS,
  nodeActive,
  nodePosition,
  sampleTimeline,
  threadActive,
  type FieldData,
  type Vec3,
} from "@/lib/field";
import { clockSeconds, type ClockRef } from "./clock";

interface Props {
  field: FieldData;
  clock: ClockRef;
  playKey: number;
  hover: string | null;
  setHover: (k: string | null) => void;
  active: boolean;
}

const C = {
  node: new THREE.Color("#8FA7D6"),
  matched: new THREE.Color("#7FB0FF"),
  active: new THREE.Color("#FFFFFF"),
  seedId: new THREE.Color("#5D86E6"),
  seedScript: new THREE.Color("#9DB0D8"),
  held: new THREE.Color("#9CC4FF"),
  snap: new THREE.Color("#DDE7FF"),
};

function setCursor(el: HTMLElement, v: string) {
  el.style.cursor = v;
}

const THREAD_CAP = 700;
const DASHES = 9;
const Y = new THREE.Vector3(0, 1, 0);

function Scene({ field, clock, playKey, hover, setHover, active }: Props) {
  const { gl, invalidate } = useThree();
  const group = useRef<THREE.Group>(null);
  const nodesRef = useRef<THREE.InstancedMesh>(null);
  const threadsRef = useRef<THREE.InstancedMesh>(null);
  const newRef = useRef<THREE.Mesh>(null);
  const rot = useRef({ yaw: -0.55, pitch: 0.32 });
  const tmp = useMemo(
    () => ({ o: new THREE.Object3D(), m: new THREE.Matrix4(), a: new THREE.Vector3(), b: new THREE.Vector3(), mid: new THREE.Vector3(), d: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), c: new THREE.Color() }),
    [],
  );
  const matched = useMemo(() => new Set(field.threads.filter((t) => t.role === "held").map((t) => t.b)), [field]);

  // Drag to rotate. This is a user action, so it may move the scene.
  useEffect(() => {
    const el = gl.domElement;
    let drag: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      rot.current.yaw += (e.clientX - drag.x) * 0.006;
      rot.current.pitch = Math.max(-0.6, Math.min(0.9, rot.current.pitch + (e.clientY - drag.y) * 0.004));
      drag = { x: e.clientX, y: e.clientY };
      invalidate();
    };
    const up = () => {
      drag = null;
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [gl, invalidate]);

  useEffect(() => {
    invalidate();
  }, [field, hover, playKey, active, invalidate]);

  useFrame(() => {
    const sec = clockSeconds(clock);
    const t = Math.min(sec, TIMELINE_SECONDS);
    const sample = sampleTimeline(field, t);
    if (group.current) {
      group.current.rotation.y = rot.current.yaw;
      group.current.rotation.x = rot.current.pitch;
    }

    // Report nodes (instanced).
    const nm = nodesRef.current;
    if (nm) {
      field.nodes.forEach((n, i) => {
        const act = nodeActive(n, hover);
        const isMatch = field.hasNew && t > 1.3 && matched.has(n.id);
        tmp.o.position.set(...n.pos);
        tmp.o.scale.setScalar(act ? 1.55 : isMatch ? 1.2 : 1);
        tmp.o.updateMatrix();
        nm.setMatrixAt(i, tmp.o.matrix);
        nm.setColorAt(i, act ? C.active : isMatch ? C.matched : C.node);
      });
      nm.count = field.nodes.length;
      nm.instanceMatrix.needsUpdate = true;
      if (nm.instanceColor) nm.instanceColor.needsUpdate = true;
    }

    // Your message.
    if (newRef.current) {
      newRef.current.visible = field.hasNew;
      newRef.current.position.set(...sample.newPos);
      newRef.current.rotation.y = t * 2.2;
    }

    // Threads (instanced thin cylinders; dashes for script threads).
    const tm = threadsRef.current;
    if (tm) {
      let used = 0;
      const seg = (a: Vec3 | THREE.Vector3, b: THREE.Vector3, thick: number, color: THREE.Color) => {
        if (used >= THREAD_CAP) return;
        tmp.a.set(a instanceof THREE.Vector3 ? a.x : a[0], a instanceof THREE.Vector3 ? a.y : a[1], a instanceof THREE.Vector3 ? a.z : a[2]);
        tmp.d.subVectors(b, tmp.a);
        const len = tmp.d.length();
        if (len < 1e-4 || thick <= 0) return;
        tmp.mid.addVectors(tmp.a, b).multiplyScalar(0.5);
        tmp.q.setFromUnitVectors(Y, tmp.d.normalize());
        tmp.s.set(thick, len, thick);
        tmp.m.compose(tmp.mid, tmp.q, tmp.s);
        tm.setMatrixAt(used, tmp.m);
        tm.setColorAt(used, color);
        used++;
      };
      const lerpV = (a: THREE.Vector3, b: THREE.Vector3, k: number) => new THREE.Vector3().lerpVectors(a, b, k);
      for (const th of field.threads) {
        const st = sample.threads[th.id];
        if (!st || st.grow <= 0) continue;
        const pa = nodePosition(field, sample, th.a);
        const pb = nodePosition(field, sample, th.b);
        const A = new THREE.Vector3(...pa);
        let B = new THREE.Vector3(...pb);
        B = lerpV(A, B, st.grow);
        if (th.role === "snap") B.y += Math.sin(t * 90) * 0.05 * st.tension;
        const act = threadActive(th, hover);
        const color = th.role === "snap" ? C.snap : th.role === "held" ? C.held : th.kind === "identifier" ? C.seedId : C.seedScript;
        const base = act ? 0.034 : th.role === "held" ? 0.022 + 0.016 * st.hold : th.role === "snap" ? 0.016 : 0.012;
        if (th.role === "snap" && st.snap > 0) {
          if (st.snap >= 1) continue;
          const k = st.snap * 0.5;
          const thick = base * (1 - st.snap);
          seg(A, lerpV(A, B, 0.5 - k), thick, color);
          seg(lerpV(A, B, 0.5 + k), B, thick, color);
          continue;
        }
        if (th.kind === "script") {
          for (let i = 0; i < DASHES; i++) {
            const s0 = i / DASHES;
            const s1 = s0 + 0.6 / DASHES;
            seg(lerpV(A, B, s0), lerpV(A, B, Math.min(s1, 1)), base, color);
          }
        } else {
          seg(A, B, base, color);
        }
      }
      tm.count = used;
      tm.instanceMatrix.needsUpdate = true;
      if (tm.instanceColor) tm.instanceColor.needsUpdate = true;
    }

    if (sec < TIMELINE_SECONDS + 0.05) invalidate();
  });

  const onNode = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const id = e.instanceId;
    if (id === undefined) return;
    setHover(`report:${field.nodes[id].id}`);
    setCursor(gl.domElement, "pointer");
  };
  const offNode = () => {
    setHover(null);
    setCursor(gl.domElement, "grab");
  };

  return (
    <>
      <ambientLight intensity={1.1} />
      <directionalLight position={[3, 4, 6]} intensity={1.6} />
      <group ref={group}>
        <instancedMesh ref={nodesRef} args={[undefined, undefined, 64]} onPointerOver={onNode} onPointerMove={onNode} onPointerOut={offNode} frustumCulled={false}>
          <icosahedronGeometry args={[0.17, 1]} />
          <meshStandardMaterial flatShading roughness={0.5} metalness={0.1} />
        </instancedMesh>
        <instancedMesh ref={threadsRef} args={[undefined, undefined, THREAD_CAP]} frustumCulled={false}>
          <cylinderGeometry args={[1, 1, 1, 6, 1, true]} />
          <meshBasicMaterial />
        </instancedMesh>
        <mesh ref={newRef} visible={false}>
          <octahedronGeometry args={[0.3, 0]} />
          <meshStandardMaterial color="#F3F7FF" emissive="#3D7BFF" emissiveIntensity={0.55} flatShading />
        </mesh>
      </group>
    </>
  );
}

export default function Field3D(props: Props) {
  return (
    <Canvas
      dpr={[1, 2]}
      frameloop={props.active ? "demand" : "never"}
      camera={{ position: [0, 0, 8.4], fov: 38 }}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      style={{ touchAction: "pan-y", cursor: "grab" }}
      aria-hidden="true"
    >
      <Scene {...props} />
    </Canvas>
  );
}
