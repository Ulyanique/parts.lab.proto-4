import { Color, DoubleSide, Mesh, MeshBasicMaterial, PMREMGenerator, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, BackSide, WebGLRenderTarget, WebGLRenderer } from "three";
import { disposeObjectResources } from "./resources/dispose";

/**
 * Процедурная фотостудия для IBL: градиентный купол и прямоугольные софтбоксы
 * с яркостью > 1 (HDR). Вертикальные полосы дают характерные блики на цилиндрах.
 * Мир — Z вверх.
 */
export function makeStudioEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const scene = new Scene();

  const dome = new Mesh(
    new SphereGeometry(80, 48, 24),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        cTop: { value: new Color("#dfe3e9") },
        cMid: { value: new Color("#8a919b") },
        cBot: { value: new Color("#7d838d") },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vP; uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot;
        void main(){ float h = vP.z; vec3 c = h>0.0 ? mix(cMid, cTop, pow(h,0.7)) : mix(cMid, cBot, pow(-h,0.6)); gl_FragColor = vec4(c,1.0); }`,
    }),
  );
  scene.add(dome);

  const box = (x: number, y: number, z: number, w: number, h: number, intensity: number, tint = "#ffffff") => {
    const c = new Color(tint).multiplyScalar(intensity);
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: c, side: DoubleSide, toneMapped: false }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  box(-34, -28, 34, 26, 18, 9, "#fff6ec"); // ключевой софтбокс
  box(40, -22, 16, 16, 28, 3.2, "#e9f1ff"); // заполняющий
  box(0, 46, 24, 54, 8, 6, "#ffffff"); // контровая полоса
  box(0, 0, 52, 34, 34, 3.5, "#ffffff"); // верхний
  box(-52, 6, 4, 5, 46, 8.5, "#ffffff"); // вертикальные полосы
  box(52, 10, 6, 5, 46, 6.5, "#fff1e0");
  box(18, -50, 8, 40, 4, 4.5, "#ffffff"); // нижняя фронтальная полоса
  box(-30, 40, 8, 30, 22, 2.6, "#f2f6ff"); // задний левый — заполнение боковых граней
  box(46, 30, 4, 22, 22, 2.2, "#fff3e6");
  box(0, -52, -10, 60, 18, 1.8, "#ffffff"); // отражение светлого пола спереди
  // тёмные «флаги» — контрастные полосы на цилиндрах и гранях
  const flag = (x: number, y: number, z: number, w: number, h: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color("#05060a"), side: DoubleSide, toneMapped: false }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  flag(-58, -34, 0, 14, 60);
  flag(30, -56, 6, 12, 60);
  flag(58, 22, 2, 10, 60);

  const pm = new PMREMGenerator(renderer);
  try {
    return pm.fromScene(scene, 0.025);
  } finally {
    pm.dispose();
    disposeObjectResources(scene);
    scene.clear();
  }
}
