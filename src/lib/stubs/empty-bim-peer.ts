/**
 * Minimal client stub for unused optional dynamic imports inside @thatopen/components-front
 * (PointCloudLoader -> potree-core, FontManager -> three TTFLoader CDN import).
 */
export class Potree {}

export class TTFLoader {
  load() {
    throw new Error("TTFLoader is disabled in this build")
  }
}
