import { clamp } from "./utils.js";

export const ROAD_ORIENTATION = Object.freeze({
  longitudinalWorldAxis: "xM",
  longitudinalScreenAxis: "x",
  positiveLongitudinalDirection: "right",
  lateralWorldAxis: "yM",
  lateralScreenAxis: "y",
  positiveLateralDirection: "down",
});

export function createRoadViewport({ width, height, map }) {
  const roadTop = height * 0.22;
  const roadHeight = height * 0.56;
  const roadLeft = 24;
  const roadRight = width - 24;
  const worldRoadWidthM = map.laneCount * map.laneWidthM;

  return {
    roadTop,
    roadBottom: roadTop + roadHeight,
    roadHeight,
    roadLeft,
    roadRight,
    worldRoadWidthM,
    worldToScreenX: (xM) => roadLeft + (xM / map.lengthM) * (roadRight - roadLeft),
    worldToScreenY: (yM) => roadTop + (yM / worldRoadWidthM) * roadHeight,
  };
}

export function getVehicleRenderGeometry(actor, viewportWidth) {
  const physicalAspectRatio = actor.lengthM / actor.widthM;
  const lengthPx = clamp(viewportWidth * 0.066, 42, 58);
  const widthPx = lengthPx / physicalAspectRatio;
  return {
    lengthPx,
    widthPx,
    physicalAspectRatio,
    frontScreenDirection: ROAD_ORIENTATION.positiveLongitudinalDirection,
  };
}

export function getVehicleHeadingRad(actor) {
  const longitudinalSpeed = Math.max(Math.abs(actor.speedMps || 0), 0.01);
  const physicalHeading = Math.atan2(actor.lateralSpeedMps || 0, longitudinalSpeed);
  return clamp(physicalHeading, -0.16, 0.16);
}
