// Purpose: Share fixed mask identifiers, operation labels and empty geometry results.

export const REGION_OCCLUSION_MASK_NAME =
  "ambient-critters.region-occlusion-mask";

export const EMPTY_OCCLUSION_SHAPE_DATA =
  Object.freeze({
    entries:
      Object.freeze([]),
    drawShapes:
      Object.freeze([]),
    shapeSignature:
      "",
    occlusionBounds:
      null,
    allShapesAreRectangles:
      false
  });

export const UNMASKED_REGION_OCCLUSION_RESULT =
  Object.freeze({
    occluded:
      false,
    masked:
      false
  });

export const RECTANGLE_MERGE_TOLERANCE =
  1;

export const POLYGON_TREE_SHAPE_TYPE =
  "polygon-tree";

export const POLYGON_TREE_CUT_OPERATION =
  "cut";

export const POLYGON_TREE_FILL_OPERATION =
  "fill";
