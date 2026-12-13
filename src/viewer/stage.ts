import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  Object3D,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { BuildResult, MaterialDef } from "../engine/build";
import { GeometryStore } from "./resources/GeometryStore";
import { MaterialLib } from "./resources/MaterialLib";
import { disposeObjectResources } from "./resources/dispose";
import { makeStudioEnvironment } from "./studio";
import { projectAxes, ProjectedAxis } from "./axes";
import { fitHalfHeight, framingScale } from "./cameraFit";

Object3D.DEFAULT_UP.set(0, 0, 1);

export interface StageOptions {
  wire: boolean;
  ortho?: boolean;
  bbox?: boolean;
  section: "off" | "x" | "y" | "z";
  sectionPos: number; // −1…1 относительно габарита
  explode: number; // 0…1
}

interface Entry {
  key: string;
  group: string;
  obj: Group;
  base: Matrix4;
  explode: [number, number, number];
  radial: number;
  meshes: Mesh[];
  caps: Mesh[];
}

export type ViewPreset = "iso" | "front" | "top" | "right";

export class Stage {
  renderer: WebGLRenderer;
  scene = new Scene();
  camera: PerspectiveCamera | OrthographicCamera;
  private perspCamera: PerspectiveCamera;
  private orthoCamera: OrthographicCamera;
  private orthoHalfH = 20;
  controls: OrbitControls;
  private model = new Group();
  private entries: Entry[] = [];
  private readonly geometries = new GeometryStore();
  private readonly materials: MaterialLib;
  private readonly environment: WebGLRenderTarget;
  private disposed = false;
  private light: DirectionalLight;
  private ground: Mesh;
  private contact: Mesh;
  private bboxWire: LineSegments;
  private raf = 0;
  private dirty = true;
  private plane = new Plane(new Vector3(0, 1, 0), 0);
  private center = new Vector3();
  private radius = 20;
  private flat = false;
  private opts: StageOptions = { wire: false, section: "off", sectionPos: 0, explode: 0 };
  private hover: string | null = null;
  private resizeObs: ResizeObserver;
  private lastSide = 0;
  private axesCb: ((axes: ProjectedAxis[]) => void) | null = null;

  constructor(private host: HTMLElement) {
    const r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer = r;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = NeutralToneMapping ?? ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    r.localClippingEnabled = true;
    r.setClearColor(0x000000, 0);
    host.appendChild(r.domElement);
    r.domElement.style.display = "block";

    this.perspCamera = new PerspectiveCamera(28, 1, 0.1, 5000);
    this.orthoCamera = new OrthographicCamera(-20, 20, 20, -20, 0.1, 5000);
    this.camera = this.perspCamera;
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.8;
    this.controls.addEventListener("change", () => (this.dirty = true));

    this.environment = makeStudioEnvironment(r);
    this.scene.environment = this.environment.texture;
    this.materials = new MaterialLib(this.plane, r.getPixelRatio());
    this.scene.environmentIntensity = 1.0;
    this.scene.add(new AmbientLight(0xffffff, 0.15));
    this.light = new DirectionalLight(0xfff4e6, 1.6);
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(2048, 2048);
    this.scene.add(this.light, this.light.target);

    this.ground = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.2, color: 0x14161a }));
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    const cv = document.createElement("canvas");
    cv.width = cv.height = 256;
    const cx = cv.getContext("2d")!;
    const g = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(10,12,16,0.55)");
    g.addColorStop(0.35, "rgba(10,12,16,0.22)");
    g.addColorStop(1, "rgba(10,12,16,0)");
    cx.fillStyle = g;
    cx.fillRect(0, 0, 256, 256);
    this.contact = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: new CanvasTexture(cv), transparent: true, depthWrite: false, toneMapped: false }));
    this.contact.renderOrder = -1;
    this.scene.add(this.contact);

    this.scene.add(this.model);

    this.bboxWire = new LineSegments(
      new EdgesGeometry(new BoxGeometry(1, 1, 1)),
      new LineBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.45 }),
    );
    this.bboxWire.visible = false;
    this.scene.add(this.bboxWire);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
    this.loop();
  }

  setMaterialDefs(defs: Record<string, MaterialDef>) {
    this.materials.setDefinitions(defs);
    for (const entry of this.entries) {
      for (let i = 0; i < entry.meshes.length; i++) {
        const mesh = entry.meshes[i];
        const id = mesh.userData.mat as string;
        mesh.material = this.materials.get(id);
        entry.caps[i].material = this.materials.cap(id);
      }
    }
    this.refreshHover();
    this.dirty = true;
  }

  onAxes(cb: ((axes: ProjectedAxis[]) => void) | null) {
    this.axesCb = cb;
    if (cb) cb(projectAxes(this.camera.quaternion));
  }

  private updateOrthoFrustum(aspect: number) {
    const h = this.orthoHalfH;
    this.orthoCamera.left = -h * aspect;
    this.orthoCamera.right = h * aspect;
    this.orthoCamera.top = h;
    this.orthoCamera.bottom = -h;
    this.orthoCamera.updateProjectionMatrix();
  }

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    const aspect = w / h;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    const scale = framingScale(aspect) / framingScale(this.perspCamera.aspect);
    this.perspCamera.position.sub(this.controls.target).multiplyScalar(scale).add(this.controls.target);
    this.orthoHalfH *= scale;
    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();
    this.updateOrthoFrustum(aspect);
    this.dirty = true;
  }

  setModel(res: BuildResult, reframe: boolean) {
    if (this.disposed) throw new Error("Stage is disposed");
    this.geometries.select(res.instances.flatMap((instance) => instance.part.bodies.map((body) => body.mesh)));
    for (const e of this.entries) this.model.remove(e.obj);
    this.entries = [];
    for (const ins of res.instances) {
      const obj = new Group();
      obj.matrixAutoUpdate = false;
      const meshes: Mesh[] = [];
      const caps: Mesh[] = [];
      for (const b of ins.part.bodies) {
        const geo = this.geometries.get(b.mesh);
        const mesh = new Mesh(geo, this.materials.get(b.material));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.mat = b.material;
        obj.add(mesh);
        meshes.push(mesh);
        const cap = new Mesh(geo, this.materials.cap(b.material));
        cap.visible = false;
        obj.add(cap);
        caps.push(cap);
      }
      this.model.add(obj);
      this.entries.push({ key: ins.key, group: ins.group, obj, base: ins.matrix.clone(), explode: ins.explode, radial: ins.radial, meshes, caps });
    }
    const bb = res.bbox;
    if (bb) {
      this.center.set((bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2, (bb.min[2] + bb.max[2]) / 2);
      this.bboxWire.position.copy(this.center);
      this.bboxWire.scale.set(
        Math.max(1e-4, bb.max[0] - bb.min[0]),
        Math.max(1e-4, bb.max[1] - bb.min[1]),
        Math.max(1e-4, bb.max[2] - bb.min[2]),
      );
      this.radius = Math.max(1, Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]) / 2);
      this.flat = bb.max[2] - bb.min[2] < 0.55 * Math.max(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1]);
      const zmin = bb.min[2];
      this.ground.position.set(this.center.x, this.center.y, zmin - this.radius * 0.0005);
      this.ground.scale.set(this.radius * 14, this.radius * 14, 1);
      this.contact.position.set(this.center.x, this.center.y, zmin + this.radius * 0.0006);
      this.contact.scale.set(this.radius * 3.4, this.radius * 3.4, 1);
      const L = this.light;
      L.position.set(this.center.x - this.radius * 1.3, this.center.y - this.radius * 1.7, this.center.z + this.radius * 4.2);
      L.target.position.copy(this.center);
      const sc = L.shadow.camera;
      const R = this.radius * 1.9;
      sc.left = -R;
      sc.right = R;
      sc.top = R;
      sc.bottom = -R;
      sc.near = this.radius * 0.5;
      sc.far = this.radius * 10;
      sc.updateProjectionMatrix();
      L.shadow.bias = -0.0004;
      L.shadow.normalBias = this.radius * 0.003;
      L.shadow.radius = 5;
      L.shadow.blurSamples = 16;
      this.controls.minDistance = this.radius * 0.6;
      this.controls.maxDistance = this.radius * 30;
      this.perspCamera.near = this.radius * 0.05;
      this.perspCamera.far = this.radius * 80;
      this.perspCamera.updateProjectionMatrix();
      this.orthoCamera.near = -this.radius * 80;
      this.orthoCamera.far = this.radius * 80;
      this.orthoHalfH = fitHalfHeight(this.radius, this.perspCamera.aspect);
      this.updateOrthoFrustum((this.host.clientWidth || 1) / (this.host.clientHeight || 1));
    }
    this.refreshHover();
    this.applyOptions(this.opts, true);
    if (reframe) this.setView("iso");
    this.dirty = true;
  }

  setView(v: ViewPreset) {
    const dist = fitHalfHeight(this.radius, this.perspCamera.aspect) / Math.tan((this.perspCamera.fov * Math.PI) / 360);
    const dir: Record<ViewPreset, [number, number, number]> = {
      iso: this.flat ? [0.5, -0.62, 0.9] : [0.62, -0.78, 0.55],
      front: [0, -1, 0.0001],
      top: [0.0001, -0.0001, 1],
      right: [1, 0, 0.0001],
    };
    const d = new Vector3(...dir[v]).normalize().multiplyScalar(dist);
    this.camera.position.copy(this.center).add(d);
    this.controls.target.copy(this.center);
    this.camera.up.set(0, 0, 1);
    if (this.camera instanceof OrthographicCamera) {
      this.orthoHalfH = fitHalfHeight(this.radius, this.perspCamera.aspect);
      this.orthoCamera.zoom = 1;
      this.updateOrthoFrustum((this.host.clientWidth || 1) / (this.host.clientHeight || 1));
    }
    this.controls.update();
    this.dirty = true;
  }

  private setProjection(ortho: boolean) {
    const targetCam = ortho ? this.orthoCamera : this.perspCamera;
    if (this.camera === targetCam) return;
    const prevCam = this.camera;
    const target = this.controls.target.clone();
    const dist = prevCam.position.distanceTo(target);
    targetCam.position.copy(prevCam.position);
    targetCam.up.copy(prevCam.up);
    if (ortho) {
      this.orthoHalfH = Math.max(0.5, dist * Math.tan((this.perspCamera.fov * Math.PI) / 360));
      this.orthoCamera.zoom = 1;
      this.updateOrthoFrustum((this.host.clientWidth || 1) / (this.host.clientHeight || 1));
    } else {
      const halfH = this.orthoHalfH / Math.max(0.05, this.orthoCamera.zoom);
      const nextDist = halfH / Math.tan((this.perspCamera.fov * Math.PI) / 360);
      const dir = prevCam.position.clone().sub(target).normalize();
      this.perspCamera.position.copy(target).addScaledVector(dir, nextDist);
    }
    this.camera = targetCam;
    this.controls.object = targetCam;
    this.controls.target.copy(target);
    this.controls.update();
  }

  applyOptions(o: StageOptions, force = false) {
    const prev = this.opts;
    this.opts = o;
    if (force || Boolean(prev.ortho) !== Boolean(o.ortho)) {
      this.setProjection(Boolean(o.ortho));
    }
    this.bboxWire.visible = Boolean(o.bbox);
    this.materials.setOptions(o.wire, o.section !== "off");
    for (const e of this.entries) for (const c of e.caps) c.visible = o.section !== "off" && e.obj.visible;
    for (const e of this.entries) this.layout(e);
    this.updateSection(true);
    this.dirty = true;
  }

  private layout(e: Entry) {
    const m = e.base.clone();
    const ex = this.opts.explode;
    if (ex > 0) {
      const unit = this.radius * 0.8 * ex;
      const p = new Vector3().setFromMatrixPosition(e.base);
      const rad = new Vector3(p.x, p.y, 0);
      if (rad.lengthSq() > 1e-9) rad.normalize();
      const off = new Vector3(e.explode[0], e.explode[1], e.explode[2]).multiplyScalar(unit).addScaledVector(rad, e.radial * unit);
      m.premultiply(new Matrix4().makeTranslation(off.x, off.y, off.z));
    }
    e.obj.matrix.copy(m);
    e.obj.matrixWorldNeedsUpdate = true;
  }

  private updateSection(force = false) {
    const o = this.opts;
    if (o.section === "off") return;
    const ax = o.section === "x" ? 0 : o.section === "y" ? 1 : 2;
    const c = this.center.getComponent(ax) + o.sectionPos * this.radius;
    const cam = this.camera.position.getComponent(ax) - c;
    const side = cam >= 0 ? 1 : -1;
    if (!force && side === this.lastSide && Math.abs(this.plane.constant) > 0) {
      // обновляем только положение плоскости
    }
    this.lastSide = side;
    const n = new Vector3();
    n.setComponent(ax, -side); // оставляем половину, обращённую от камеры → срез виден
    this.plane.normal.copy(n);
    this.plane.constant = side * c;
  }

  setHidden(h: Set<string>) {
    for (const e of this.entries) {
      e.obj.visible = !h.has(e.group);
      for (const c of e.caps) c.visible = this.opts.section !== "off" && e.obj.visible;
    }
    this.dirty = true;
  }

  setHover(g: string | null) {
    if (g === this.hover) return;
    this.hover = g;
    this.refreshHover();
  }

  private refreshHover() {
    const g = this.hover;
    for (const e of this.entries) {
      for (const m of e.meshes) {
        const id = m.userData.mat as string;
        m.material = g && e.group === g ? this.materials.highlight(id) : this.materials.get(id);
      }
    }
    this.dirty = true;
  }

  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/png");
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const changed = this.controls.update();
    if (changed || this.dirty) {
      this.updateSection();
      this.renderer.render(this.scene, this.camera);
      if (this.axesCb) this.axesCb(projectAxes(this.camera.quaternion));
      this.dirty = false;
    }
  };

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.axesCb = null;
    this.resizeObs.disconnect();
    this.controls.dispose();
    this.model.clear();
    this.scene.remove(this.model);
    this.entries = [];
    this.geometries.dispose();
    this.materials.dispose();
    this.scene.environment = null;
    this.environment.dispose();
    disposeObjectResources(this.scene);
    this.light.shadow.dispose();
    this.scene.clear();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
