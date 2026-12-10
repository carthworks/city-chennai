import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { sharedInkLineMat } from './materials';

interface BaseInkProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  material?: THREE.Material;
  color?: number | string;
  castShadow?: boolean;
  receiveShadow?: boolean;
  thresholdAngle?: number;
  outline?: boolean;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onPointerOver?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: (e: ThreeEvent<PointerEvent>) => void;
}

interface InkBoxProps extends BaseInkProps {
  args: [number, number, number];
}

interface InkCylinderProps extends BaseInkProps {
  args: [number, number, number, number?];
}

interface InkConeProps extends BaseInkProps {
  args: [number, number, number?];
}

function useOptionalEdges(
  geometry: THREE.BufferGeometry,
  thresholdAngle: number,
  enabled: boolean
) {
  const edges = useMemo(
    () => (enabled ? new THREE.EdgesGeometry(geometry, thresholdAngle) : null),
    [geometry, thresholdAngle, enabled]
  );
  useEffect(() => {
    return () => {
      edges?.dispose();
    };
  }, [edges]);
  return edges;
}

export function InkBox({
  args,
  position,
  rotation,
  scale,
  material,
  color = '#f7f4ec',
  castShadow = true,
  receiveShadow = true,
  thresholdAngle = 22,
  outline = false,
  onClick,
  onPointerOver,
  onPointerOut,
}: InkBoxProps) {
  const geometry = useMemo(
    () => new THREE.BoxGeometry(args[0], args[1], args[2]),
    [args[0], args[1], args[2]]
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  const edges = useOptionalEdges(geometry, thresholdAngle, outline);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh
        geometry={geometry}
        material={material}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        onClick={onClick}
        onPointerOver={onPointerOver}
        onPointerOut={onPointerOut}
      >
        {!material && (
          <meshStandardMaterial color={color} roughness={0.78} metalness={0.04} />
        )}
      </mesh>
      {edges && <lineSegments geometry={edges} material={sharedInkLineMat} />}
    </group>
  );
}

export function InkCylinder({
  args,
  position,
  rotation,
  scale,
  material,
  color = '#f7f4ec',
  castShadow = true,
  receiveShadow = true,
  thresholdAngle = 26,
  outline = false,
  onClick,
  onPointerOver,
  onPointerOut,
}: InkCylinderProps) {
  const segs = args[3] ?? 24;
  const geometry = useMemo(
    () => new THREE.CylinderGeometry(args[0], args[1], args[2], segs),
    [args[0], args[1], args[2], segs]
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  const edges = useOptionalEdges(geometry, thresholdAngle, outline);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh
        geometry={geometry}
        material={material}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        onClick={onClick}
        onPointerOver={onPointerOver}
        onPointerOut={onPointerOut}
      >
        {!material && (
          <meshStandardMaterial color={color} roughness={0.78} metalness={0.04} />
        )}
      </mesh>
      {edges && <lineSegments geometry={edges} material={sharedInkLineMat} />}
    </group>
  );
}

export function InkCone({
  args,
  position,
  rotation,
  scale,
  material,
  color = '#d9784c',
  castShadow = true,
  receiveShadow = true,
  thresholdAngle = 26,
  outline = false,
  onClick,
  onPointerOver,
  onPointerOut,
}: InkConeProps) {
  const segs = args[2] ?? 20;
  const geometry = useMemo(
    () => new THREE.ConeGeometry(args[0], args[1], segs),
    [args[0], args[1], segs]
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  const edges = useOptionalEdges(geometry, thresholdAngle, outline);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh
        geometry={geometry}
        material={material}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        onClick={onClick}
        onPointerOver={onPointerOver}
        onPointerOut={onPointerOut}
      >
        {!material && (
          <meshStandardMaterial color={color} roughness={0.78} metalness={0.04} />
        )}
      </mesh>
      {edges && <lineSegments geometry={edges} material={sharedInkLineMat} />}
    </group>
  );
}
