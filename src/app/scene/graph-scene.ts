import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  QuadraticBezierCurve3,
  Raycaster,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ChordNode,
  ChordQuality,
  CircleGraph,
  NodeId,
  SceneState,
  StructuralEdgeKind,
} from '../core/graph/graph.model';
import { COLORS, FUNCTION_COLORS } from '../design-tokens';
import { homePosition, KEY_ADVANCE, nearestSpin, Point3 } from './graph-layout';
import { createLabelMaterial, NodeLabels } from './node-label';

/** Medidas por calidad, en unidades de mundo. `reach` y `label` se multiplican por la escala. */
interface ShapeSpec {
  readonly idle: number;
  readonly active: number;
  /** Del centro al borde visible: ahí empiezan y terminan los arcos. */
  readonly reach: number;
  /** Del centro al punto más saliente: el rótulo flota justo delante. */
  readonly front: number;
  readonly label: number;
  readonly idleLabel: number;
  readonly ring: number;
}

const SHAPES: Record<ChordQuality, ShapeSpec> = {
  major: {
    idle: 0.74,
    active: 0.84,
    reach: 1,
    front: 1,
    label: 1.5,
    idleLabel: 1.6,
    ring: 1.15,
  },
  minor: {
    idle: 1.02,
    active: 1.12,
    reach: 0.6,
    front: 0.74,
    label: 1,
    idleLabel: 1.16,
    ring: 0.86,
  },
  diminished: {
    idle: 1.12,
    active: 1.45,
    reach: 0.5,
    front: 1.2,
    label: 0.58,
    idleLabel: 0.95,
    ring: 0.76,
  },
};

const EDGE_RADIUS: Record<StructuralEdgeKind, number> = {
  fifth: 0.085,
  relative: 0.055,
  leading: 0.035,
};

const SELECTED_SCALE = 1.08;
const FIELD_OF_VIEW = 32;
const HOME_AZIMUTH = 0.24;
/** Algo por debajo del centro: así los acordes de la tonalidad, arriba, no se tapan. */
const HOME_POLAR = Math.PI / 2 + 0.2;
const LOOK_AT = new Vector3(0, 0.35, -0.4);
/** Contorno que debe caber siempre: el del círculo y el de los mayores de la tonalidad. */
const FRAME_RADIUS = 7;
const KEY_FRAME_RADIUS = 7.35;

/** Con esta constante el movimiento queda resuelto en unos 600 ms. */
const DAMPING_RATE = 7.5;
const TAP_SLOP = 6;
const TAP_REACH = 28;

const ARC_RADIUS = 0.06;
const ARROW_LENGTH = 0.42;
const ARROW_RADIUS = 0.18;
const ARC_GAP = 0.1;
const DASH_PERIOD = 0.42;
/** Curvaturas que se prueban, de la más suave a la más abierta, a ambos lados. */
const SWAYS = [0.4, 0.55, 0.25, 0.75, 0.95, 1.2].flatMap((sway) => [sway, -sway]);
const TRAVEL_SECONDS = 1.5;
const TRAVEL_LAPS = 2;

/** Bucle de los sus: rodea el anillo y deja un hueco abajo a la derecha para la nota nueva. */
const LOOP_RADIUS = 1.32;
const LOOP_ARC = Math.PI * 1.45;
const SATELLITE_START = -Math.PI / 5;
const SATELLITE_STEP = Math.PI / 4;

const UP = new Vector3(0, 1, 0);

interface NodeView {
  readonly node: ChordNode;
  readonly home: Point3;
  readonly shape: ShapeSpec;
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly label: Sprite;
  readonly labelMaterial: SpriteMaterial;
  readonly targetColor: Color;
  active: boolean;
  /** De la tonalidad, elegido o destino de un salto: se ve más grande. */
  prominent: boolean;
  advance: number;
  targetAdvance: number;
  scale: number;
  targetScale: number;
}

/** Nota añadida a un acorde: una cuenta oscura sobre su borde. */
interface SatelliteView {
  readonly parent: NodeView;
  /** Ángulo en pantalla, en radianes. */
  readonly angle: number;
  readonly bead: Mesh;
  /** Solo se rotulan las del acorde elegido. */
  readonly label: { readonly sprite: Sprite; readonly material: SpriteMaterial } | null;
}

interface EdgeView {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly kind: StructuralEdgeKind;
  readonly source: NodeView;
  readonly target: NodeView;
}

interface ArcView {
  readonly source: NodeView;
  readonly target: NodeView;
  /** Desvío lateral, relativo a la longitud, para rodear nodos intermedios. */
  readonly sway: number;
  /** Los saltos fuera de la tonalidad van a trazos. */
  readonly dashed: boolean;
  /** Grosor relativo: mayor en la resolución fuerte, menor si antes resuelve en sí mismo. */
  readonly weight: number;
  readonly tube: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly arrow: Mesh;
  readonly traveler: Mesh;
  curve: QuadraticBezierCurve3;
}

/** Dibuja el grafo con three.js. No conoce Angular ni teoría musical. */
export class GraphScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.5, 200);
  private readonly controls: OrbitControls;
  private readonly resizeObserver: ResizeObserver;
  private readonly raycaster = new Raycaster();
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly labels = new NodeLabels(() => this.invalidate());

  private readonly geometries = createGeometries();
  private readonly lineMaterial = new MeshBasicMaterial({ color: COLORS.line });
  private readonly activeLineMaterial = new MeshBasicMaterial({
    color: new Color(COLORS.line).lerp(new Color(COLORS.ink), 0.5),
  });
  private readonly inkMaterial = new MeshBasicMaterial({ color: COLORS.ink });

  private readonly nodes = new Map<NodeId, NodeView>();
  private readonly edges: EdgeView[] = [];
  private readonly arcGroup = new Group();
  private readonly ring = new Mesh(this.geometries.ring, this.inkMaterial);
  private arcs: ArcView[] = [];
  private readonly loop = new Group();
  private readonly satelliteGroup = new Group();
  private satellites: SatelliteView[] = [];

  private state: SceneState | null = null;
  private selected: NodeView | null = null;
  private spin = 0;
  private targetSpin = 0;
  private settling = false;
  private resettingView = false;
  /** Segundos de recorrido de las esferas viajeras; `null` si están paradas. */
  private travelTime: number | null = null;

  private frameId = 0;
  private lastTime: number | null = null;
  private fitDistance = 0;
  private width = 0;
  private height = 0;
  private press: { id: number; x: number; y: number } | null = null;
  private hoveredId: NodeId | null = null;

  constructor(
    private readonly host: HTMLElement,
    graph: CircleGraph,
    private readonly onSelect: (id: NodeId) => void,
    private readonly onHover?: (id: NodeId | null) => void,
  ) {
    // Va primero: si WebGL falla, lanza antes de registrar nada en el DOM.
    this.renderer = new WebGLRenderer({ antialias: true });
    this.scene.background = new Color(COLORS.paper);

    const sun = new DirectionalLight('#ffffff', 1.9);
    sun.position.set(-5, 9, 10);
    this.scene.add(new HemisphereLight('#ffffff', '#b9c4d2', 2.1), sun, this.arcGroup, this.ring);
    this.ring.visible = false;
    this.loop.add(new Mesh(this.geometries.loop, this.inkMaterial), this.buildLoopArrow());
    this.loop.visible = false;
    this.scene.add(this.loop, this.satelliteGroup);

    this.buildNodes(graph);
    this.buildEdges(graph);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.cursor = 'grab';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);

    this.camera.position.copy(homeDirection()).multiplyScalar(30).add(LOOK_AT);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(LOOK_AT);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.enablePan = false;
    this.controls.minAzimuthAngle = -Math.PI / 3;
    this.controls.maxAzimuthAngle = Math.PI / 3;
    this.controls.minPolarAngle = (40 * Math.PI) / 180;
    this.controls.maxPolarAngle = (125 * Math.PI) / 180;
    this.controls.addEventListener('change', this.invalidate);
    this.controls.addEventListener('start', this.cancelViewReset);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.clearPress);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('webglcontextrestored', this.invalidate);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
  }

  update(state: SceneState): void {
    const previous = this.state;
    this.state = state;
    const degrees = new Map(state.degrees.map((degree) => [degree.nodeId, degree]));
    const reached = new Set(
      state.leapEdges.filter((edge) => edge.source === state.selectedId).map((edge) => edge.target),
    ).add(state.selectedId);

    for (const view of this.nodes.values()) {
      const { id } = view.node;
      const degree = degrees.get(id);
      const lit = !degree && reached.has(id);
      const paint = degree
        ? FUNCTION_COLORS[degree.harmonicFunction]
        : lit
          ? { fill: COLORS.reach, ink: COLORS.reachInk }
          : { fill: COLORS.idle, ink: COLORS.idleInk };
      const numeral = degree?.numeral ?? (lit ? state.roles.get(id)?.[0]?.numeral : null);
      view.active = degree !== undefined;
      view.prominent = view.active || lit;
      view.targetAdvance = degree ? KEY_ADVANCE : 0;
      view.targetScale =
        (view.prominent ? view.shape.active : view.shape.idle) *
        (id === state.selectedId ? SELECTED_SCALE : 1);
      view.targetColor.set(paint.fill);
      const name = state.names.get(id);
      // Con color, el tipo va en su propia línea: junto al nombre no se leería.
      const stacked = state.satellites.has(id);
      view.labelMaterial.map = this.labels.get(
        stacked ? (name?.root ?? '') : `${name?.root}${name?.suffix}`,
        stacked ? (name?.suffix ?? null) : null,
        numeral ?? null,
        paint.ink,
      );
    }
    this.labels.prune(new Set([...this.nodes.values()].map((view) => view.labelMaterial.map)));

    for (const edge of this.edges) {
      edge.mesh.material =
        edge.source.active && edge.target.active ? this.activeLineMaterial : this.lineMaterial;
    }

    this.targetSpin = nearestSpin(this.spin, state.key.position);
    this.selected = this.nodes.get(state.selectedId) ?? null;
    this.ring.visible = this.selected !== null;
    this.loop.visible = state.resolvesInPlace;
    this.rebuildSatellites(state);

    const sameArcs =
      previous?.selectedId === state.selectedId &&
      previous.degreeEdges === state.degreeEdges &&
      previous.strongTarget === state.strongTarget &&
      previous.resolvesInPlace === state.resolvesInPlace;
    if (!sameArcs) this.rebuildArcs(state);

    this.settling = true;
    if (!previous || this.reducedMotion.matches) this.settle();
    this.invalidate();
  }

  resetView(): void {
    this.resettingView = true;
    this.invalidate();
  }

  dispose(): void {
    cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.removeEventListener('change', this.invalidate);
    this.controls.removeEventListener('start', this.cancelViewReset);
    this.controls.dispose();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.clearPress);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    canvas.removeEventListener('webglcontextrestored', this.invalidate);

    this.clearArcs();
    this.clearSatellites();
    for (const view of this.nodes.values()) {
      view.mesh.material.dispose();
      view.labelMaterial.dispose();
    }
    this.labels.dispose();
    for (const geometry of Object.values(this.geometries)) geometry.dispose();
    this.lineMaterial.dispose();
    this.activeLineMaterial.dispose();
    this.inkMaterial.dispose();
    this.renderer.dispose();
    canvas.remove();
    // Un fotograma pedido durante la limpieza ya no debe ejecutarse.
    cancelAnimationFrame(this.frameId);
    this.frameId = -1;
  }

  // --- Construcción ---

  private buildNodes(graph: CircleGraph): void {
    for (const node of graph.nodes) {
      const shape = SHAPES[node.quality];
      const mesh = new Mesh(
        this.geometries[node.quality],
        new MeshLambertMaterial({
          color: COLORS.idle,
          flatShading: node.quality === 'diminished',
        }),
      );
      const labelMaterial = createLabelMaterial();
      const label = new Sprite(labelMaterial);
      this.scene.add(mesh, label);
      this.nodes.set(node.id, {
        node,
        home: homePosition(node),
        shape,
        mesh,
        label,
        labelMaterial,
        targetColor: new Color(COLORS.idle),
        active: false,
        prominent: false,
        advance: 0,
        targetAdvance: 0,
        scale: shape.idle,
        targetScale: shape.idle,
      });
    }
  }

  private buildEdges(graph: CircleGraph): void {
    for (const { kind, source, target } of graph.edges) {
      const sourceView = this.nodes.get(source);
      const targetView = this.nodes.get(target);
      if (!sourceView || !targetView) continue;
      const geometry = kind === 'leading' ? this.geometries.dashes : this.geometries.rod;
      const mesh = new Mesh(geometry, this.lineMaterial);
      this.scene.add(mesh);
      this.edges.push({ mesh, kind, source: sourceView, target: targetView });
    }
  }

  private rebuildArcs(state: SceneState): void {
    this.clearArcs();
    const edges = [
      ...state.degreeEdges.map((edge) => ({ ...edge, dashed: false })),
      ...state.leapEdges.map((edge) => ({ ...edge, dashed: true })),
    ];
    for (const edge of edges) {
      const source = this.nodes.get(edge.source);
      const target = this.nodes.get(edge.target);
      if (!source || !target || edge.source !== state.selectedId) continue;
      const tube = new Mesh<BufferGeometry, MeshBasicMaterial>(
        new BufferGeometry(),
        this.inkMaterial,
      );
      const arrow = new Mesh(this.geometries.arrow, this.inkMaterial);
      const traveler = new Mesh(this.geometries.traveler, this.inkMaterial);
      traveler.visible = false;
      this.arcGroup.add(tube, arrow, traveler);
      this.arcs.push({
        source,
        target,
        sway: this.chooseSway(source, target),
        dashed: edge.dashed,
        weight: edge.target === state.strongTarget ? 1.9 : state.resolvesInPlace ? 0.6 : 1,
        tube,
        arrow,
        traveler,
        curve: new QuadraticBezierCurve3(),
      });
    }
    this.travelTime = this.arcs.length > 0 && !this.reducedMotion.matches ? 0 : null;
  }

  /** La curva más suave que, en la vista inicial, no tapa otro acorde destacado ni se sale. */
  private chooseSway(source: NodeView, target: NodeView): number {
    const camera = new PerspectiveCamera(FIELD_OF_VIEW, this.camera.aspect, 0.5, 200);
    camera.position
      .copy(homeDirection())
      .multiplyScalar(this.fitDistance || 30)
      .add(LOOK_AT);
    camera.lookAt(LOOK_AT);
    camera.updateMatrixWorld();
    // Unidades de mundo que ocupa media altura de pantalla a la distancia del círculo.
    const halfHeight = Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * (this.fitDistance || 30);
    const halfWidth = halfHeight * this.camera.aspect;
    const project = (point: Vector3) => {
      const { x, y } = point.clone().project(camera);
      return { x: x * halfWidth, y: y * halfHeight };
    };

    const obstacles = [...this.nodes.values()]
      .filter((view) => view.prominent && view !== source && view !== target)
      .map((view) => ({
        ...project(this.restPosition(view)),
        reach: view.shape.reach * view.targetScale,
      }));
    const from = this.restPosition(source);
    const to = this.restPosition(target);

    let best = 0;
    let bestClearance = -Infinity;
    for (const sway of SWAYS) {
      const curve = arcCurve(from, to, sway);
      let clearance = Infinity;
      for (let step = 2; step < 23; step++) {
        const { x, y } = project(curve.getPoint(step / 24));
        clearance = Math.min(clearance, halfWidth - Math.abs(x), halfHeight - Math.abs(y));
        for (const obstacle of obstacles) {
          clearance = Math.min(
            clearance,
            Math.hypot(x - obstacle.x, y - obstacle.y) - obstacle.reach,
          );
        }
      }
      if (clearance > 0.2) return sway;
      if (clearance > bestClearance) {
        best = sway;
        bestClearance = clearance;
      }
    }
    return best;
  }

  /** Dónde quedará el nodo cuando termine la animación en curso. */
  private restPosition({ home, targetAdvance }: NodeView): Vector3 {
    const cos = Math.cos(this.targetSpin);
    const sin = Math.sin(this.targetSpin);
    return new Vector3(
      home.x * cos - home.y * sin,
      home.x * sin + home.y * cos,
      home.z + targetAdvance,
    );
  }

  private buildLoopArrow(): Mesh {
    const arrow = new Mesh(this.geometries.arrow, this.inkMaterial);
    arrow.position.set(Math.cos(LOOP_ARC) * LOOP_RADIUS, Math.sin(LOOP_ARC) * LOOP_RADIUS, 0);
    // El cono apunta hacia arriba: girarlo lo deja tangente al bucle.
    arrow.rotation.z = LOOP_ARC;
    return arrow;
  }

  private rebuildSatellites(state: SceneState): void {
    this.clearSatellites();
    for (const [id, notes] of state.satellites) {
      const parent = this.nodes.get(id);
      if (!parent) continue;
      notes.forEach((note, index) => {
        const bead = new Mesh(this.geometries.bead, this.inkMaterial);
        this.satelliteGroup.add(bead);
        let label: SatelliteView['label'] = null;
        if (parent === this.selected) {
          const material = createLabelMaterial();
          material.map = this.labels.get(note, null, null, '#ffffff');
          const sprite = new Sprite(material);
          this.satelliteGroup.add(sprite);
          label = { sprite, material };
        }
        const angle = SATELLITE_START - index * (label ? SATELLITE_STEP : SATELLITE_STEP * 0.7);
        this.satellites.push({ parent, angle, bead, label });
      });
    }
  }

  private clearSatellites(): void {
    for (const { label } of this.satellites) label?.material.dispose();
    this.satellites = [];
    this.satelliteGroup.clear();
  }

  private clearArcs(): void {
    for (const { tube } of this.arcs) tube.geometry.dispose();
    this.arcs = [];
    this.arcGroup.clear();
  }

  // --- Bucle bajo demanda ---

  private readonly invalidate = (): void => {
    if (this.frameId === 0) this.frameId = requestAnimationFrame(this.frame);
  };

  private readonly frame = (time: number): void => {
    this.frameId = 0;
    const elapsed = this.lastTime === null ? 1 / 60 : Math.min((time - this.lastTime) / 1000, 0.1);

    if (this.settling) this.advanceNodes(elapsed);
    if (this.travelTime !== null && !this.settling) this.advanceTravelers(elapsed);
    if (this.resettingView) this.advanceViewReset(elapsed);
    this.controls.update();
    this.render();

    const busy = this.settling || this.travelTime !== null || this.resettingView;
    if (busy) this.invalidate();
    this.lastTime = this.frameId === 0 ? null : time;
  };

  private advanceNodes(elapsed: number): void {
    const blend = 1 - Math.exp(-DAMPING_RATE * elapsed);
    let remaining = Math.abs(this.targetSpin - this.spin);
    this.spin += (this.targetSpin - this.spin) * blend;
    for (const view of this.nodes.values()) {
      remaining = Math.max(
        remaining,
        Math.abs(view.targetAdvance - view.advance),
        Math.abs(view.targetScale - view.scale),
      );
      view.advance += (view.targetAdvance - view.advance) * blend;
      view.scale += (view.targetScale - view.scale) * blend;
      view.mesh.material.color.lerp(view.targetColor, blend);
    }
    if (remaining < 0.004) this.settle();
    else this.placeGraph();
  }

  private settle(): void {
    this.spin = this.targetSpin;
    for (const view of this.nodes.values()) {
      view.advance = view.targetAdvance;
      view.scale = view.targetScale;
      view.mesh.material.color.copy(view.targetColor);
    }
    this.settling = false;
    this.placeGraph();
  }

  private advanceTravelers(elapsed: number): void {
    this.travelTime = (this.travelTime ?? 0) + elapsed;
    const laps = this.travelTime / TRAVEL_SECONDS;
    const moving = laps < TRAVEL_LAPS;
    for (const { traveler, curve } of this.arcs) {
      traveler.visible = moving;
      if (moving) curve.getPoint(laps % 1, traveler.position);
    }
    if (!moving) this.travelTime = null;
  }

  private advanceViewReset(elapsed: number): void {
    const home = homeDirection().multiplyScalar(this.fitDistance).add(LOOK_AT);
    const blend = this.reducedMotion.matches ? 1 : 1 - Math.exp(-DAMPING_RATE * elapsed);
    this.camera.position.lerp(home, blend);
    if (this.camera.position.distanceTo(home) < 0.02) {
      this.camera.position.copy(home);
      this.resettingView = false;
    }
  }

  private readonly cancelViewReset = (): void => {
    this.resettingView = false;
  };

  /** Coloca nodos, aristas y arcos según el giro y el avance actuales. */
  private placeGraph(): void {
    const cos = Math.cos(this.spin);
    const sin = Math.sin(this.spin);
    for (const { home, mesh, advance, scale } of this.nodes.values()) {
      // Solo gira la posición: las piezas siguen derechas.
      mesh.position.set(home.x * cos - home.y * sin, home.x * sin + home.y * cos, home.z + advance);
      mesh.scale.setScalar(scale);
    }

    const along = new Vector3();
    const side = new Vector3();
    const depth = new Vector3();
    const basis = new Matrix4();
    for (const { mesh, kind, source, target } of this.edges) {
      const start = source.mesh.position;
      along.subVectors(target.mesh.position, start);
      const length = along.length();
      along.divideScalar(length);
      side.set(along.y, -along.x, 0).normalize();
      depth.crossVectors(side, along);
      mesh.quaternion.setFromRotationMatrix(basis.makeBasis(side, along, depth));
      mesh.position.copy(start);
      const radius = kind === 'leading' ? 1 : EDGE_RADIUS[kind];
      mesh.scale.set(radius, length, radius);
    }

    for (const arc of this.arcs) this.placeArc(arc);
  }

  private placeArc(arc: ArcView): void {
    const { source, target } = arc;
    const full = arcCurve(source.mesh.position, target.mesh.position, arc.sway);
    const sourceReach =
      source.scale * (source === this.selected ? source.shape.ring + 0.05 : source.shape.reach);
    const start = exitParameter(full, 0, sourceReach);
    const tip = exitParameter(full, 1, target.scale * target.shape.reach + ARC_GAP);
    if (tip <= start) return;
    const tipPoint = full.getPoint(tip);
    const base = Math.max(start, exitParameterFrom(full, tip, ARROW_LENGTH));
    const basePoint = full.getPoint(base);

    arc.curve = subCurve(full, start, base);
    arc.tube.geometry.dispose();
    arc.tube.geometry = arc.dashed
      ? dashedTube(arc.curve, ARC_RADIUS * arc.weight)
      : new TubeGeometry(arc.curve, 28, ARC_RADIUS * arc.weight, 8);
    arc.arrow.position.copy(basePoint);
    const spread = Math.max(0.75, Math.sqrt(arc.weight));
    arc.arrow.scale.set(spread, 1, spread);
    arc.arrow.quaternion.setFromUnitVectors(UP, tipPoint.sub(basePoint).normalize());
  }

  private render(): void {
    if (this.width === 0 || this.height === 0 || !this.state) return;
    const toCamera = new Vector3();
    for (const view of this.nodes.values()) {
      const { mesh, label, shape, scale } = view;
      toCamera.subVectors(this.camera.position, mesh.position).normalize();
      label.position.copy(mesh.position).addScaledVector(toCamera, scale * shape.front * 1.1);
      label.scale.setScalar(scale * (view.prominent ? shape.label : shape.idleLabel));
    }
    if (this.selected) {
      const { mesh, scale, shape } = this.selected;
      this.ring.position.copy(mesh.position);
      this.ring.quaternion.copy(this.camera.quaternion);
      this.ring.scale.setScalar(scale * shape.ring);
      this.loop.position.copy(mesh.position);
      this.loop.quaternion.copy(this.camera.quaternion);
      this.loop.scale.setScalar(scale * shape.ring);
    }
    this.placeSatellites();
    this.renderer.render(this.scene, this.camera);
  }

  /** Van sobre el anillo del elegido o en el borde del nodo, siempre de cara a la cámara. */
  private placeSatellites(): void {
    const right = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const toCamera = new Vector3();
    for (const { parent, angle, bead, label } of this.satellites) {
      const { mesh, shape, scale } = parent;
      const orbit = scale * (label ? shape.ring : shape.reach);
      const size = label ? 0.3 : 0.11;
      toCamera.subVectors(this.camera.position, mesh.position).normalize();
      bead.position
        .copy(mesh.position)
        .addScaledVector(right, Math.cos(angle) * orbit)
        .addScaledVector(up, Math.sin(angle) * orbit)
        // Por delante del nodo, para que el anillo o una arista no la corten.
        .addScaledVector(toCamera, label ? 0.25 : scale * 0.45);
      bead.scale.setScalar(size);
      if (label) {
        label.sprite.position.copy(bead.position).addScaledVector(toCamera, size * 1.1);
        label.sprite.scale.setScalar(size * 1.75);
      }
    }
  }

  // --- Encuadre ---

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (width === 0 || height === 0) return;
    const pixelRatio = Math.min(devicePixelRatio, 2);
    if (
      width === this.width &&
      height === this.height &&
      pixelRatio === this.renderer.getPixelRatio()
    ) {
      return;
    }
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // Conserva el acercamiento relativo que haya elegido la persona.
    const distance = fitDistance(this.camera.aspect);
    const offset = this.camera.position.clone().sub(LOOK_AT);
    const zoom = this.fitDistance === 0 ? 1 : offset.length() / this.fitDistance;
    this.fitDistance = distance;
    this.controls.minDistance = distance * 0.4;
    this.controls.maxDistance = distance * 1.35;
    this.camera.position.copy(LOOK_AT).add(offset.setLength(distance * zoom));
    this.controls.update();
    // Cambiar el tamaño borra el canvas: se pinta ya para que no parpadee.
    this.render();
  }

  // --- Puntero ---

  private readonly onPointerDown = (event: PointerEvent): void => {
    // Un segundo dedo es un gesto de acercar, no un toque.
    this.press = event.isPrimary
      ? { id: event.pointerId, x: event.clientX, y: event.clientY }
      : null;
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.press && this.press.id === event.pointerId && isDrag(this.press, event)) {
      this.press = null;
    }
    if (event.pointerType !== 'touch' && event.buttons === 0) this.hover(this.pick(event));
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const press = this.press;
    this.press = null;
    const id = this.pick(event);
    if (event.pointerType !== 'touch') this.hover(id);
    if (event.button !== 0 || press?.id !== event.pointerId || isDrag(press, event)) return;
    if (id) this.onSelect(id);
  };

  private readonly onPointerLeave = (): void => {
    this.press = null;
    this.hover(null);
  };

  private readonly clearPress = (): void => {
    this.press = null;
  };

  private hover(id: NodeId | null): void {
    this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
    if (id === this.hoveredId) return;
    this.hoveredId = id;
    this.onHover?.(id);
  }

  /** Nodo bajo el puntero o, si no hay, el más cercano en pantalla. */
  private pick(event: PointerEvent): NodeId | null {
    const bounds = this.renderer.domElement.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const pointer = new Vector2((x / bounds.width) * 2 - 1, 1 - (y / bounds.height) * 2);
    this.raycaster.setFromCamera(pointer, this.camera);
    const views = [...this.nodes.values()];
    const [hit] = this.raycaster.intersectObjects(
      views.map((view) => view.mesh),
      false,
    );
    if (hit) return views.find((view) => view.mesh === hit.object)?.node.id ?? null;

    let nearest: NodeId | null = null;
    let nearestDistance = event.pointerType === 'touch' ? TAP_REACH : TAP_REACH / 4;
    const projected = new Vector3();
    for (const { node, mesh } of views) {
      projected.copy(mesh.position).project(this.camera);
      const distance = Math.hypot(
        ((projected.x + 1) / 2) * bounds.width - x,
        ((1 - projected.y) / 2) * bounds.height - y,
      );
      if (distance < nearestDistance) {
        nearest = node.id;
        nearestDistance = distance;
      }
    }
    return nearest;
  }
}

/** Geometrías compartidas, de tamaño unidad. */
function createGeometries() {
  const minor = new RoundedBoxGeometry(1, 1, 1, 4, 0.13);
  minor.rotateY(-0.42).rotateX(0.2);
  // Pirámide triangular con el origen cerca de su centro visual.
  const diminished = new ConeGeometry(0.66, 1.08, 3).rotateY(0.3).translate(0, 0.16, 0);
  return {
    major: new SphereGeometry(1, 40, 28),
    minor,
    diminished,
    ring: new TorusGeometry(1, 0.045, 10, 72),
    loop: new TorusGeometry(LOOP_RADIUS, 0.05, 8, 56, LOOP_ARC),
    bead: new SphereGeometry(1, 20, 14),
    rod: new CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0),
    dashes: createDashes(),
    arrow: new ConeGeometry(ARROW_RADIUS, ARROW_LENGTH, 18).translate(0, ARROW_LENGTH / 2, 0),
    traveler: new SphereGeometry(0.17, 16, 12),
  };
}

/** Línea discontinua de largo 1 que se curva hacia un lado para rodear al acorde menor. */
function createDashes(): BufferGeometry {
  const bow = new QuadraticBezierCurve3(
    new Vector3(0, 0, 0),
    new Vector3(1.9, 0.5, 0),
    new Vector3(0, 1, 0),
  );
  const count = 13;
  const dashes = Array.from({ length: count }, (_, index) => {
    const start = index / count;
    return new TubeGeometry(subCurve(bow, start, start + 0.6 / count), 3, EDGE_RADIUS.leading, 6);
  });
  const merged = mergeGeometries(dashes);
  for (const dash of dashes) dash.dispose();
  return merged;
}

/** Trazos de largo parecido sea cual sea la longitud del arco. */
function dashedTube(curve: QuadraticBezierCurve3, radius: number): BufferGeometry {
  const count = Math.max(2, Math.round(curve.getLength() / DASH_PERIOD));
  const dashes = Array.from(
    { length: count },
    (_, index) =>
      // El último trazo llega hasta la punta de la flecha.
      new TubeGeometry(subCurve(curve, (index + 0.45) / count, (index + 1) / count), 4, radius, 6),
  );
  const merged = mergeGeometries(dashes);
  for (const dash of dashes) dash.dispose();
  return merged;
}

/** Curva entre dos centros que se arquea hacia el espectador y un poco hacia un lado. */
function arcCurve(start: Vector3, end: Vector3, sway: number): QuadraticBezierCurve3 {
  const flat = new Vector3(end.x - start.x, end.y - start.y, 0);
  const control = start.clone().add(end).multiplyScalar(0.5);
  control.x -= flat.y * sway;
  control.y += flat.x * sway;
  control.z = Math.max(start.z, end.z) + 0.4 + flat.length() * 0.16;
  return new QuadraticBezierCurve3(start.clone(), control, end.clone());
}

/** Parámetro en el que la curva sale de una esfera centrada en uno de sus extremos. */
function exitParameter(curve: QuadraticBezierCurve3, from: 0 | 1, radius: number): number {
  const center = from === 0 ? curve.v0 : curve.v2;
  const steps = 80;
  for (let step = 1; step <= steps; step++) {
    const t = from === 0 ? step / steps : 1 - step / steps;
    if (curve.getPoint(t).distanceTo(center) >= radius) return t;
  }
  return 1 - from;
}

/** Retrocede desde `tip` hasta alejarse `distance` de ese punto. */
function exitParameterFrom(curve: QuadraticBezierCurve3, tip: number, distance: number): number {
  const origin = curve.getPoint(tip);
  let t = tip;
  while (t > 0 && curve.getPoint(t).distanceTo(origin) < distance) t -= 0.005;
  return Math.max(t, 0);
}

/** Tramo [from, to] de una curva cuadrática, que también es una curva cuadrática. */
function subCurve(curve: QuadraticBezierCurve3, from: number, to: number): QuadraticBezierCurve3 {
  const start = curve.getPoint(from);
  const tangent = new Vector3()
    .subVectors(curve.v1, curve.v0)
    .multiplyScalar(1 - from)
    .add(new Vector3().subVectors(curve.v2, curve.v1).multiplyScalar(from));
  const control = start.clone().addScaledVector(tangent, to - from);
  return new QuadraticBezierCurve3(start, control, curve.getPoint(to));
}

/** Distancia mínima a la que el círculo entero cabe en la vista inicial. */
function fitDistance(aspect: number): number {
  const vertical = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  const horizontal = vertical * aspect;
  const toCamera = homeDirection();
  const right = new Vector3().crossVectors(UP, toCamera).normalize();
  const up = new Vector3().crossVectors(toCamera, right);
  let distance = 0;
  for (let step = 0; step < 36; step++) {
    const angle = (step * Math.PI) / 18;
    const y = Math.cos(angle);
    // Los tres mayores de la tonalidad, arriba, están adelantados.
    const inKey = y > 0.8;
    const radius = inKey ? KEY_FRAME_RADIUS : FRAME_RADIUS;
    const point = new Vector3(Math.sin(angle) * radius, y * radius, inKey ? KEY_ADVANCE : 0);
    point.sub(LOOK_AT);
    const depth = point.dot(toCamera);
    distance = Math.max(
      distance,
      depth + Math.abs(point.dot(right)) / horizontal,
      depth + Math.abs(point.dot(up)) / vertical,
    );
  }
  return distance;
}

function homeDirection(): Vector3 {
  return new Vector3().setFromSphericalCoords(1, HOME_POLAR, HOME_AZIMUTH);
}

function isDrag(press: { x: number; y: number }, event: PointerEvent): boolean {
  return Math.hypot(event.clientX - press.x, event.clientY - press.y) >= TAP_SLOP;
}
