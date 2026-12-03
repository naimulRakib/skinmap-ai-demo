import regionData from "../../../packages/contracts/face-regions.json";

/** MediaPipe 478-landmark index loops, shared with services/vision (same JSON file). */
export type FaceRegionName = keyof typeof regionData.regions;
export const FACE_REGIONS = regionData.regions as Record<FaceRegionName, number[]>;
export const REGION_NAMES = Object.keys(FACE_REGIONS) as FaceRegionName[];

export interface Pt {
  x: number;
  y: number;
}

export function regionPoints(landmarks: Pt[], name: FaceRegionName): Pt[] {
  return FACE_REGIONS[name].map((i) => landmarks[i]);
}
