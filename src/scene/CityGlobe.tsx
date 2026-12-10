import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

interface CityGlobeProps {
  nightFactorRef: React.MutableRefObject<number>;
}

const GLASS_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GLASS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uNight;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 3.2);

    // Dual soft studio specular reflections across the curved glass
    vec3 L1 = normalize(vec3(0.55, 0.72, 0.42));
    vec3 L2 = normalize(vec3(-0.62, 0.45, 0.64));
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 48.0);
    float spec2 = pow(max(dot(N, H2), 0.0), 28.0);

    vec3 dayRim = vec3(0.92, 0.97, 1.0);
    vec3 nightRim = vec3(0.62, 0.78, 1.0);
    vec3 rimCol = mix(dayRim, nightRim, uNight);

    vec3 col = rimCol * (0.42 + 0.58 * fresnel);
    col += vec3(1.0, 0.99, 0.95) * (spec1 * 0.55 + spec2 * 0.22);

    float alpha = 0.02 + fresnel * mix(0.38, 0.46, uNight) + spec1 * 0.24 + spec2 * 0.1;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.68));
  }
`;

export function CityGlobe({ nightFactorRef }: CityGlobeProps) {
  const glassMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GLASS_VERTEX_SHADER,
        fragmentShader: GLASS_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        fog: false,
        uniforms: {
          uNight: { value: 0 },
        },
      }),
    []
  );

  useEffect(() => {
    return () => {
      glassMaterial.dispose();
    };
  }, [glassMaterial]);

  useFrame(() => {
    glassMaterial.uniforms.uNight.value = nightFactorRef.current;
  });

  return (
    <group>
      {/* Abyssal Ocean Floor Disc beneath wavy sea */}
      <mesh position={[0, -1.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[63.9, 72]} />
        <meshStandardMaterial color={0x193748} roughness={0.95} />
      </mesh>

      {/* Lower Globe Containment Hemisphere */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[64.3, 64, 28, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5]} />
        <meshStandardMaterial
          color={0x252a34}
          roughness={0.88}
          metalness={0.12}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Brushed Brass Equatorial Collar Ring */}
      <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[64.7, 1.0, 16, 96]} />
        <meshStandardMaterial color={0xc5a265} roughness={0.38} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[64.5, 0.22, 10, 96]} />
        <meshStandardMaterial color={0x2a2e38} roughness={0.5} metalness={0.4} />
      </mesh>

      {/* Sculpted Museum Pedestal Stand */}
      <group position={[0, -64.5, 0]}>
        {/* Brass Globe Cradle Collar */}
        <mesh position={[0, 3.2, 0]}>
          <cylinderGeometry args={[26, 20, 4.2, 48]} />
          <meshStandardMaterial color={0xc5a265} roughness={0.38} metalness={0.65} />
        </mesh>
        {/* Turned Dark Walnut Neck */}
        <mesh position={[0, -1.2, 0]}>
          <cylinderGeometry args={[17, 23, 5.2, 48]} />
          <meshStandardMaterial color={0x2c2420} roughness={0.68} metalness={0.12} />
        </mesh>
        {/* Brass Accent Ring */}
        <mesh position={[0, -4.0, 0]}>
          <cylinderGeometry args={[25, 26, 1.0, 48]} />
          <meshStandardMaterial color={0xc5a265} roughness={0.38} metalness={0.65} />
        </mesh>
        {/* Heavy Plinth Base */}
        <mesh position={[0, -6.4, 0]}>
          <cylinderGeometry args={[32, 35, 3.8, 56]} />
          <meshStandardMaterial color={0x1f2228} roughness={0.75} metalness={0.15} />
        </mesh>
      </group>

      {/* Crystalline Glass Globe Dome (non-raycasted so city clicks pass right through) */}
      <mesh raycast={() => null} material={glassMaterial} renderOrder={20}>
        <sphereGeometry args={[65.0, 64, 40]} />
      </mesh>
    </group>
  );
}
