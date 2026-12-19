export type Vec2 = {
  x: number;
  y: number;
};

export type ComponentCategory = 'sources' | 'mirrors' | 'lenses' | 'objects';

export type LightSourceKind =
  | 'bulb'
  | 'flashlight'
  | 'laser-red'
  | 'laser-green'
  | 'laser-blue'
  | 'led'
  | 'spotlight'
  | 'point'
  | 'multi-ray'
  | 'adjustable-beam';

export type MirrorKind =
  | 'flat-mirror'
  | 'concave-mirror'
  | 'convex-mirror'
  | 'semicircle-mirror'
  | 'curved-mirror';

export type LensKind =
  | 'biconvex-lens'
  | 'biconcave-lens'
  | 'plano-convex-lens'
  | 'plano-concave-lens'
  | 'meniscus-lens'
  | 'cylindrical-lens';

export type OpticalObjectKind =
  | 'prism-triangle'
  | 'prism-rect'
  | 'glass-clear'
  | 'glass-colored'
  | 'block-transparent'
  | 'water-tank'
  | 'optical-fiber'
  | 'slit-barrier'
  | 'opaque-barrier'
  | 'white-screen'
  | 'object-arrow'
  | 'object-circle'
  | 'object-letter';

export type OpticalKind =
  | LightSourceKind
  | MirrorKind
  | LensKind
  | OpticalObjectKind;

export interface OpticalItemBase {
  id: string;
  kind: OpticalKind;
  category: ComponentCategory;
  name: string;
  x: number;
  y: number;
  angle: number; // radians
  scale: number;
}

export interface LightSourceItem extends OpticalItemBase {
  category: 'sources';
  kind: LightSourceKind;
  color: string; // hex
  intensity: number; // 0.1 - 1.5
  spread: number; // degrees 0 - 360
  range: number; // max ray length px
  enabled: boolean;
  rayCount: number;
  beamWidth: number; // px (for collimated beams)
}

export interface MirrorItem extends OpticalItemBase {
  category: 'mirrors';
  kind: MirrorKind;
  length: number; // chord / length px
  curvature: number; // -1..1 (positive concave toward +x normal, negative convex)
  curveOffset: number; // px bend offset for free curved mirror
  reflectivity: number; // 0.1 - 1
}

export interface LensItem extends OpticalItemBase {
  category: 'lenses';
  kind: LensKind;
  height: number; // aperture height px
  thickness: number; // visual center/edge thickness px
  focalLength: number; // magnitude px (positive for converging, negative for diverging where applicable)
  refractiveIndex: number; // 1.1 - 2.2
}

export interface ExtraOpticalItem extends OpticalItemBase {
  category: 'objects';
  kind: OpticalObjectKind;
  width: number;
  height: number;
  refractiveIndex: number;
  dispersion: number; // Cauchy dispersion strength (0..0.12)
  tintColor: string; // hex for colored glass / water / letter
  slitWidth: number; // px for slit-barrier
  bendAmount: number; // px for optical fiber bend
  letter: string; // single char for object-letter
  opacity: number; // 0.05..1
}

export type OpticalItem =
  | LightSourceItem
  | MirrorItem
  | LensItem
  | ExtraOpticalItem;

export interface RaySegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  intensity: number;
  wavelengthNm?: number; // present for spectral dispersed rays
  isVirtual?: boolean;
  distStart: number; // cumulative distance from origin for pulse animation
  isTIR?: boolean;
}

export interface HitAnnotation {
  x: number;
  y: number;
  nx: number; // unit normal pointing toward incident side
  ny: number;
  inDirX: number; // pointing away from hit back along incoming ray
  inDirY: number;
  outDirX: number; // reflected or refracted dir
  outDirY: number;
  angleInDeg: number;
  angleOutDeg: number;
  kind: 'reflect' | 'refract' | 'tir';
  color: string;
}

export interface FocalMarker {
  itemId: string;
  x: number;
  y: number;
  label: string;
  isVirtual: boolean;
  axisX1: number;
  axisY1: number;
  axisX2: number;
  axisY2: number;
  focalLength: number;
}

export interface ImageObservation {
  lensOrMirrorId: string;
  objectId: string;
  objectLabel: string;
  objectX: number;
  objectY: number;
  objectHeight: number;
  imageX: number;
  imageY: number;
  imageHeight: number; // negative means inverted
  s: number; // object distance (px)
  sPrime: number; // image distance (px)
  f: number; // focal length (px)
  magnification: number;
  isReal: boolean;
  isInverted: boolean;
  letter?: string;
  objectKind: 'object-arrow' | 'object-circle' | 'object-letter';
  color: string;
}

export interface ScreenHit {
  screenId: string;
  x: number;
  y: number;
  color: string;
  intensity: number;
  wavelengthNm?: number;
}

export interface TraceResult {
  segments: RaySegment[];
  virtualSegments: RaySegment[];
  annotations: HitAnnotation[];
  focalMarkers: FocalMarker[];
  imageObservations: ImageObservation[];
  screenHits: ScreenHit[];
}

export interface AnalysisFlags {
  showNormals: boolean;
  showAngles: boolean;
  showFocalPoints: boolean;
  showPrincipalAxis: boolean;
  showDistances: boolean;
  showProtractor: boolean;
  showGrid: boolean;
  showPulses: boolean;
}

export interface ProtractorState {
  x: number;
  y: number;
  angle: number;
  radius: number;
}

export interface CameraState {
  x: number; // world coord at canvas center
  y: number;
  zoom: number;
}

export interface ExperimentPreset {
  id: string;
  number: number;
  title: string;
  shortDesc: string;
  principle: string;
  formula: string;
  items: OpticalItem[];
  recommendedAnalysis?: Partial<AnalysisFlags>;
}

export interface SavedExperiment {
  id: string;
  name: string;
  updatedAt: number;
  items: OpticalItem[];
}
