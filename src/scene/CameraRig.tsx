import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { CameraCommand, SimRegistry } from '../types';

export const OVERVIEW_CAMERA_POS: [number, number, number] = [132, 74, 138];
export const OVERVIEW_TARGET: [number, number, number] = [0, -8, 0];
export const EXPLORE_CAMERA_POS: [number, number, number] = [24, 15, 28];
export const EXPLORE_TARGET: [number, number, number] = [0, 1.2, 4];

interface CameraRigProps {
  command: CameraCommand | null;
  simRegistryRef: React.MutableRefObject<SimRegistry>;
  compassArrowRef?: React.MutableRefObject<HTMLSpanElement | null>;
  onFollowStop?: () => void;
  onUserInteract?: () => void;
}

export function CameraRig({
  command,
  simRegistryRef,
  compassArrowRef,
  onFollowStop,
  onUserInteract,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, size } = useThree();

  // Widen vertical FOV on narrow portrait viewports so the full glass globe fits cleanly
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const aspect = size.width / Math.max(1, size.height);
    const nextFov =
      aspect < 0.95
        ? THREE.MathUtils.clamp(40 / Math.pow(aspect, 0.36), 40, 58)
        : 40;
    if (Math.abs(camera.fov - nextFov) > 0.1) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  const keysRef = useRef<Set<string>>(new Set());
  const flyRef = useRef<{
    active: boolean;
    target: THREE.Vector3;
    position: THREE.Vector3;
  }>({
    active: false,
    target: new THREE.Vector3(...OVERVIEW_TARGET),
    position: new THREE.Vector3(...OVERVIEW_CAMERA_POS),
  });

  const followRef = useRef<{
    entityId: string | null;
    hasPrev: boolean;
    prevPos: THREE.Vector3;
    snapTimer: number;
  }>({
    entityId: null,
    hasPrev: false,
    prevPos: new THREE.Vector3(),
    snapTimer: 0,
  });

  const lastAzRef = useRef<number | null>(null);
  const tmpVec = useMemo(() => new THREE.Vector3(), []);
  const fwdVec = useMemo(() => new THREE.Vector3(), []);
  const rightVec = useMemo(() => new THREE.Vector3(), []);
  const moveDelta = useMemo(() => new THREE.Vector3(), []);
  const desiredCam = useMemo(() => new THREE.Vector3(), []);

  // Keyboard tracking for WASD + Arrow keys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      keysRef.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onBlur = () => keysRef.current.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // React to incoming camera commands
  useEffect(() => {
    if (!command) return;
    if (command.type === 'overview') {
      followRef.current.entityId = null;
      flyRef.current.active = true;
      flyRef.current.target.set(...OVERVIEW_TARGET);
      flyRef.current.position.set(...OVERVIEW_CAMERA_POS);
    } else if (command.type === 'explore') {
      followRef.current.entityId = null;
      flyRef.current.active = true;
      flyRef.current.target.set(...EXPLORE_TARGET);
      flyRef.current.position.set(...EXPLORE_CAMERA_POS);
    } else if (command.type === 'snapNorth') {
      const controls = controlsRef.current;
      if (controls) {
        followRef.current.entityId = null;
        flyRef.current.active = true;
        flyRef.current.target.copy(controls.target);
        const offset = camera.position.clone().sub(controls.target);
        const horizDist = Math.max(4, Math.hypot(offset.x, offset.z));
        flyRef.current.position.set(
          controls.target.x,
          controls.target.y + offset.y,
          controls.target.z + horizDist
        );
      }
    } else if (command.type === 'zoom') {
      const controls = controlsRef.current;
      if (controls) {
        flyRef.current.active = true;
        flyRef.current.target.copy(controls.target);
        const offset = camera.position.clone().sub(controls.target);
        const nextLen = THREE.MathUtils.clamp(
          offset.length() * command.factor,
          15,
          215
        );
        offset.normalize().multiplyScalar(nextLen);
        flyRef.current.position.copy(controls.target).add(offset);
      }
    } else if (command.type === 'flyTo') {
      followRef.current.entityId = null;
      flyRef.current.active = true;
      flyRef.current.target.set(...command.target);
      flyRef.current.position.set(...command.position);
    } else if (command.type === 'follow') {
      flyRef.current.active = false;
      followRef.current.entityId = command.entityId;
      followRef.current.hasPrev = false;
      followRef.current.snapTimer = 1.2;
    } else if (command.type === 'unfollow') {
      followRef.current.entityId = null;
      followRef.current.hasPrev = false;
    }
  }, [command]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(rawDelta, 0.05);

    // 1. WASD / Arrow panning
    const keys = keysRef.current;
    let moveForward = 0;
    let moveRight = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveRight += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveRight -= 1;

    if (moveForward !== 0 || moveRight !== 0) {
      flyRef.current.active = false;
      onUserInteract?.();
      if (followRef.current.entityId) {
        followRef.current.entityId = null;
        followRef.current.hasPrev = false;
        onFollowStop?.();
      }

      camera.getWorldDirection(fwdVec);
      fwdVec.y = 0;
      if (fwdVec.lengthSq() > 0.0001) fwdVec.normalize();
      rightVec.crossVectors(fwdVec, camera.up).normalize();

      const panSpeed = 28 * dt;
      moveDelta
        .set(0, 0, 0)
        .addScaledVector(fwdVec, moveForward * panSpeed)
        .addScaledVector(rightVec, moveRight * panSpeed);

      const nextTargetX = THREE.MathUtils.clamp(
        controls.target.x + moveDelta.x,
        -46,
        46
      );
      const nextTargetZ = THREE.MathUtils.clamp(
        controls.target.z + moveDelta.z,
        -46,
        46
      );
      const appliedX = nextTargetX - controls.target.x;
      const appliedZ = nextTargetZ - controls.target.z;

      controls.target.x += appliedX;
      controls.target.z += appliedZ;
      camera.position.x += appliedX;
      camera.position.z += appliedZ;
    }

    // 2. Smooth Fly-To Transition
    if (flyRef.current.active) {
      const alpha = 1 - Math.exp(-5.2 * dt);
      controls.target.lerp(flyRef.current.target, alpha);
      camera.position.lerp(flyRef.current.position, alpha);

      if (
        controls.target.distanceTo(flyRef.current.target) < 0.08 &&
        camera.position.distanceTo(flyRef.current.position) < 0.15
      ) {
        controls.target.copy(flyRef.current.target);
        camera.position.copy(flyRef.current.position);
        flyRef.current.active = false;
      }
    }

    // 3. Follow Vehicle / Train Mode
    if (followRef.current.entityId) {
      const ok = simRegistryRef.current.getEntityWorldPos(
        followRef.current.entityId,
        tmpVec
      );
      if (ok) {
        if (!followRef.current.hasPrev) {
          followRef.current.prevPos.copy(tmpVec);
          followRef.current.hasPrev = true;
        }
        if (followRef.current.snapTimer > 0) {
          followRef.current.snapTimer -= dt;
          const alpha = 1 - Math.exp(-6.0 * dt);
          controls.target.lerp(tmpVec, alpha);
          desiredCam.set(tmpVec.x + 11, 9.5, tmpVec.z + 12);
          camera.position.lerp(desiredCam, alpha);
        } else {
          moveDelta.subVectors(tmpVec, followRef.current.prevPos);
          controls.target.add(moveDelta);
          camera.position.add(moveDelta);
        }
        followRef.current.prevPos.copy(tmpVec);
      }
    }

    controls.update();

    if (compassArrowRef?.current) {
      const azDeg =
        (Math.atan2(
          camera.position.x - controls.target.x,
          camera.position.z - controls.target.z
        ) *
          180) /
        Math.PI;
      if (
        lastAzRef.current === null ||
        Math.abs(azDeg - lastAzRef.current) >= 0.25
      ) {
        lastAzRef.current = azDeg;
        compassArrowRef.current.style.transform = `rotate(${azDeg.toFixed(1)}deg)`;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={OVERVIEW_TARGET}
      enableDamping
      dampingFactor={0.07}
      minDistance={15}
      maxDistance={215}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI / 2.02}
      rotateSpeed={0.85}
      zoomSpeed={0.95}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      onStart={() => {
        // User dragging cancels active flyTo smoothly
        flyRef.current.active = false;
        onUserInteract?.();
      }}
    />
  );
}
