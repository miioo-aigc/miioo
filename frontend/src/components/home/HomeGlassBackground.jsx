/**
 * @file HomeGlassBackground.jsx
 * @structure-index
 * 展示：定稿首页整块玻璃，固定#111111底色及青色镜面反射。
 * 动态：无切割整板，整体倾斜，射线拾取弹簧浮起；超出视口覆盖倾斜余量。
 * 边界：装饰层不拦截前景，隐藏暂停/减少动态静帧；释放GPU资源。
 * 更新：2026-12-11 整板覆盖背景，冷蓝玻璃与镜面反射，降低偏红虹彩。
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function roundedShape(points, gap, radius) {
  const center = points.reduce((sum, point) => sum.add(point), new THREE.Vector2()).multiplyScalar(1 / points.length);
  const inset = points.map(point => point.clone().lerp(center, Math.min(.12, gap / point.distanceTo(center))));
  const shape = new THREE.Shape();
  inset.forEach((point, i) => {
    const previous = inset[(i + inset.length - 1) % inset.length];
    const next = inset[(i + 1) % inset.length];
    const r = Math.min(radius, point.distanceTo(previous) * .2, point.distanceTo(next) * .2);
    const entry = point.clone().add(previous.clone().sub(point).normalize().multiplyScalar(r));
    const exit = point.clone().add(next.clone().sub(point).normalize().multiplyScalar(r));
    if (!i) shape.moveTo(entry.x, entry.y); else shape.lineTo(entry.x, entry.y);
    shape.quadraticCurveTo(point.x, point.y, exit.x, exit.y);
  });
  shape.closePath();
  return shape;
}

export default function HomeGlassBackground() {
  const ref = useRef(null);
  useEffect(() => {
    const host = ref.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); }
    catch { return undefined; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setClearColor('#111111');
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 20000);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    // Tint the actual environment emitters before baking, not just the surface specular.
    {
      room.traverse(object => {
        if (object.isLight) object.color.set('#2DC3E1');
        const materials = object.material ? (Array.isArray(object.material) ? object.material : [object.material]) : [];
        materials.forEach(material => {
          if (material.emissive) material.emissive.set('#2DC3E1');
          if (!material.color) return;
          const intensity = Math.max(material.color.r, material.color.g, material.color.b);
          material.color.set('#2DC3E1').multiplyScalar(intensity);
        });
      });
    }
    const environment = pmrem.fromScene(room, .015);
    scene.environment = environment.texture; scene.environmentIntensity = .28;
    room.dispose(); pmrem.dispose();
    const key = new THREE.DirectionalLight('#2DC3E1', 1.15); key.position.set(-500, 700, 900); scene.add(key);
    const rim = new THREE.DirectionalLight('#2DC3E1', .45); rim.position.set(800, -300, 400); scene.add(rim);
    const group = new THREE.Group(); scene.add(group);
    const pointer = new THREE.Vector2(3, 3);
    const glowPoint = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let width = 1, height = 1, blockW = 1, blockH = 1, scale = 1;
    let frame = 0, previous = 0, lastBuild = -1, inside = false;
    const pieces = Array.from({ length: 1 }, () => {
      const material = new THREE.MeshPhysicalMaterial({
        color: '#111111', roughness: .25, clearcoat: .06, clearcoatRoughness: .18,
        specularColor: '#2DC3E1', specularIntensity: .5, iridescence: .08, iridescenceIOR: 1.3,
        iridescenceThicknessRange: [320, 580], envMapIntensity: .48,
      });
      material.onBeforeCompile = shader => {
        {
          // Anchor the #111111 base after tone mapping; retain cyan specular reflections without diffuse tint.
          shader.fragmentShader = shader.fragmentShader.replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', 'vec3 outgoingLight = totalSpecular;');
          shader.fragmentShader = shader.fragmentShader.replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>' + String.fromCharCode(10) + 'gl_FragColor.rgb = vec3(0.005605392) + gl_FragColor.rgb;');
        }
      };
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); group.add(mesh);
      return { mesh, material, velocity: 0, hover: 0, center: new THREE.Vector2() };
    });
    const rebuild = () => {
      const cells = [[[0, 0], [1, 0], [1, 1], [0, 1]]];
      cells.forEach((cell, i) => {
        const points = cell.map(([u,v]) => width < height ? new THREE.Vector2((v-.5)*blockW, (.5-u)*blockH) : new THREE.Vector2((u-.5)*blockW, (.5-v)*blockH));
        const center = points.reduce((sum, p) => sum.add(p), new THREE.Vector2()).multiplyScalar(1 / points.length);
        const geometry = new THREE.ExtrudeGeometry(roundedShape(points.map(p => p.clone().sub(center)), 7*scale, 20*scale), { depth: 13*scale, bevelEnabled: true, bevelThickness: 2.6*scale, bevelSize: 2.6*scale, bevelSegments: 3, curveSegments: 8, steps: 1 });
        const piece = pieces[i]; piece.mesh.geometry.dispose(); piece.mesh.geometry = geometry; piece.center.copy(center); piece.mesh.position.x = center.x; piece.mesh.position.y = center.y;
      });
    };
    const draw = (dt = 0) => {
      if (lastBuild < 0) { rebuild(); lastBuild = 0; }
      const ease = 1 - Math.exp(-dt / .3);
      group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, inside ? pointer.x*.045-.008 : -.008, ease);
      group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, inside ? -pointer.y*.035+.005 : .005, ease);
      group.updateMatrixWorld(true); raycaster.setFromCamera(pointer, camera);
      const hits = inside ? raycaster.intersectObjects(pieces.map(p => p.mesh)) : [];
      glowPoint.set(pointer.x*width/2, pointer.y*height/2, 0);
      pieces.forEach(piece => {
        const hovered = hits[0]?.object === piece.mesh;
        const target = hovered ? 18*scale : 0;
        piece.velocity += ((target-piece.mesh.position.z)*170 - piece.velocity*19)*dt;
        piece.mesh.position.z += piece.velocity*dt;
        piece.hover = THREE.MathUtils.lerp(piece.hover, hovered ? 1 : 0, ease);
        piece.mesh.rotation.x = THREE.MathUtils.lerp(piece.mesh.rotation.x, hovered ? -(glowPoint.y-piece.center.y)/blockH*.08 : 0, ease);
        piece.mesh.rotation.y = THREE.MathUtils.lerp(piece.mesh.rotation.y, hovered ? (glowPoint.x-piece.center.x)/blockW*.08 : 0, ease);
        piece.material.iridescence = .08 + .04*piece.hover; piece.material.envMapIntensity = (.48)+(.08)*piece.hover;
      });
      renderer.render(scene, camera);
    };
    const tick = now => {
      frame = 0;
      if (document.hidden || reduced.matches) { previous = 0; return; }
      const dt = previous ? Math.min(.033, (now-previous)/1000) : 1/60; previous = now;
      draw(dt); frame = requestAnimationFrame(tick);
    };
    const resize = () => {
      const box = host.getBoundingClientRect(); width = Math.max(1, box.width); height = Math.max(1, box.height);
      renderer.setSize(width, height); camera.aspect = width/height; camera.position.z = height/(2*Math.tan(Math.PI/12)); camera.updateProjectionMatrix();
      blockW = width * 1.3 + height * .12; blockH = height * 1.3 + width * .12; scale = Math.max(.45, width * .89 / 1730); lastBuild = -1; draw();
    };
    const move = event => {
      if (event.pointerType === 'touch' || reduced.matches) return;
      const box = host.getBoundingClientRect(); pointer.set((event.clientX-box.left)/width*2-1, 1-(event.clientY-box.top)/height*2); inside = true;
    };
    const leave = () => { inside = false; pointer.set(3,3); };
    const resume = () => { cancelAnimationFrame(frame); previous = 0; draw(); if (!document.hidden && !reduced.matches) frame = requestAnimationFrame(tick); };
    const observer = new ResizeObserver(resize); observer.observe(host);
    window.addEventListener('pointermove', move, { passive: true }); window.addEventListener('blur', leave); document.documentElement.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', resume); reduced.addEventListener('change', resume);
    const lost = event => { event.preventDefault(); cancelAnimationFrame(frame); };
    renderer.domElement.addEventListener('webglcontextlost', lost);
    renderer.domElement.addEventListener('webglcontextrestored', resume);
    resize(); resume();
    return () => {
      observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('pointermove', move); window.removeEventListener('blur', leave); document.documentElement.removeEventListener('pointerleave', leave);
      document.removeEventListener('visibilitychange', resume); reduced.removeEventListener('change', resume);
      renderer.domElement.removeEventListener('webglcontextlost', lost); renderer.domElement.removeEventListener('webglcontextrestored', resume);
      pieces.forEach(p => { p.mesh.geometry.dispose(); p.material.dispose(); }); environment.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, []);
  return <div ref={ref} aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#050507', pointerEvents: 'none' }} />;
}
