import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

interface PostProcessingRigProps {
  bloomEnabled: boolean;
  tiltShiftEnabled: boolean;
  isMobile?: boolean;
  nightFactorRef: React.MutableRefObject<number>;
}

const TiltShiftHShader = {
  uniforms: {
    tDiffuse: { value: null },
    h: { value: 1 / 1200 },
    focusPos: { value: 0.5 },
    focusWidth: { value: 0.14 },
    focusFeather: { value: 0.44 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float h;
    uniform float focusPos;
    uniform float focusWidth;
    uniform float focusFeather;
    varying vec2 vUv;

    void main() {
      float blur = smoothstep(focusWidth, focusFeather, abs(vUv.y - focusPos));
      float stepSize = h * blur;
      vec4 sum = vec4(0.0);
      sum += texture2D(tDiffuse, vec2(vUv.x - 4.0 * stepSize, vUv.y)) * 0.051;
      sum += texture2D(tDiffuse, vec2(vUv.x - 3.0 * stepSize, vUv.y)) * 0.0918;
      sum += texture2D(tDiffuse, vec2(vUv.x - 2.0 * stepSize, vUv.y)) * 0.12245;
      sum += texture2D(tDiffuse, vec2(vUv.x - 1.0 * stepSize, vUv.y)) * 0.1531;
      sum += texture2D(tDiffuse, vUv) * 0.1633;
      sum += texture2D(tDiffuse, vec2(vUv.x + 1.0 * stepSize, vUv.y)) * 0.1531;
      sum += texture2D(tDiffuse, vec2(vUv.x + 2.0 * stepSize, vUv.y)) * 0.12245;
      sum += texture2D(tDiffuse, vec2(vUv.x + 3.0 * stepSize, vUv.y)) * 0.0918;
      sum += texture2D(tDiffuse, vec2(vUv.x + 4.0 * stepSize, vUv.y)) * 0.051;
      gl_FragColor = sum;
    }
  `,
};

const TiltShiftVShader = {
  uniforms: {
    tDiffuse: { value: null },
    v: { value: 1 / 800 },
    focusPos: { value: 0.5 },
    focusWidth: { value: 0.14 },
    focusFeather: { value: 0.44 },
    saturation: { value: 1.07 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float v;
    uniform float focusPos;
    uniform float focusWidth;
    uniform float focusFeather;
    uniform float saturation;
    varying vec2 vUv;

    void main() {
      float blur = smoothstep(focusWidth, focusFeather, abs(vUv.y - focusPos));
      float stepSize = v * blur;
      vec4 sum = vec4(0.0);
      sum += texture2D(tDiffuse, vec2(vUv.x, vUv.y - 4.0 * stepSize)) * 0.051;
      sum += texture2D(tDiffuse, vec2(vUv.x, vUv.y - 3.0 * stepSize)) * 0.0918;
      sum += texture2D(tDiffuse, vec2(vUv.x, vUv.y - 2.0 * stepSize)) * 0.12245;
      sum += texture2D(tDiffuse, vec2(vUv.x, vUv.y - 1.0 * stepSize)) * 0.1531;
      sum += texture2D(tDiffuse, vUv) * 0.1633;
      sum += texture2D(tDiffuse, vec2(vUv.x, vUv.y + 1.0 * stepSize)) * 0.1531;
      sum += texture2D(tDiffuse, vec2(vUv.x, vUv.y + 2.0 * stepSize)) * 0.12245;
      sum += texture2D(tDiffuse, vec2(vUv.x, vUv.y + 3.0 * stepSize)) * 0.0918;
      sum += texture2D(tDiffuse, vec2(vUv.x, vUv.y + 4.0 * stepSize)) * 0.051;

      float luma = dot(sum.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 lifted = mix(vec3(luma), sum.rgb, saturation);
      gl_FragColor = vec4(clamp(lifted, 0.0, 1.0), sum.a);
    }
  `,
};

export function PostProcessingRig({
  bloomEnabled,
  tiltShiftEnabled,
  isMobile = false,
  nightFactorRef,
}: PostProcessingRigProps) {
  const { gl, scene, camera, size } = useThree();

  const pipeline = useMemo(() => {
    const pixelRatio = gl.getPixelRatio();
    const width = Math.max(1, Math.floor(size.width * pixelRatio));
    const height = Math.max(1, Math.floor(size.height * pixelRatio));

    const rt = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: !isMobile && gl.capabilities.isWebGL2 ? 4 : 0,
    });
    rt.texture.name = 'PostProcessingRig.rt';

    const composer = new EffectComposer(gl, rt);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.width, size.height),
      0.35,
      0.55,
      0.98
    );
    const outputPass = new OutputPass();
    const tiltHPass = new ShaderPass(TiltShiftHShader);
    const tiltVPass = new ShaderPass(TiltShiftVShader);

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    composer.addPass(tiltHPass);
    composer.addPass(tiltVPass);

    return {
      rt,
      composer,
      renderPass,
      bloomPass,
      outputPass,
      tiltHPass,
      tiltVPass,
    };
  }, [gl, scene, camera, isMobile]);

  useEffect(() => {
    const pixelRatio = gl.getPixelRatio();
    pipeline.composer.setPixelRatio(pixelRatio);
    pipeline.composer.setSize(size.width, size.height);
    pipeline.bloomPass.setSize(size.width, size.height);
    pipeline.tiltHPass.uniforms.h.value = 1.6 / Math.max(1, size.width);
    pipeline.tiltVPass.uniforms.v.value = 1.6 / Math.max(1, size.height);
  }, [pipeline, gl, size.width, size.height]);

  useEffect(() => {
    return () => {
      pipeline.renderPass.dispose();
      pipeline.bloomPass.dispose();
      pipeline.outputPass.dispose();
      pipeline.tiltHPass.dispose();
      pipeline.tiltVPass.dispose();
      pipeline.composer.dispose();
      pipeline.rt.dispose();
    };
  }, [pipeline]);

  useEffect(() => {
    let lastReport = 0;
    const prevAfter = scene.onAfterRender;
    scene.onAfterRender = function (renderer, sc, cam, geometry, material, group) {
      if (typeof prevAfter === 'function') {
        prevAfter.call(this, renderer, sc, cam, geometry, material, group);
      }
      const now = performance.now();
      if (now - lastReport > 450) {
        lastReport = now;
        (window as unknown as Record<string, unknown>).__chennaiPerf = {
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
        };
      }
    };
    return () => {
      scene.onAfterRender = prevAfter;
    };
  }, [scene]);

  useFrame(({ gl: renderer, scene: sc, camera: cam }) => {
    const nf = nightFactorRef.current;
    const needsBloom = bloomEnabled && nf > 0.02;
    if (!needsBloom && !tiltShiftEnabled) {
      renderer.render(sc, cam);
      return;
    }

    pipeline.bloomPass.enabled = needsBloom;
    pipeline.bloomPass.strength = 0.04 + nf * 0.46;
    pipeline.tiltHPass.enabled = tiltShiftEnabled;
    pipeline.tiltVPass.enabled = tiltShiftEnabled;

    pipeline.composer.render();
  }, 1);

  return null;
}
