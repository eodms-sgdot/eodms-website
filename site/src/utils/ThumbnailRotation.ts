interface Point {
  x: number;
  y: number;
}

/** Reassign image corners while retaining the original projected parallelogram. */
export function rotatedThumbnailCorners(topLeft: Point, bottomLeft: Point, topRight: Point, quarterTurns: number): [Point, Point, Point] {
  const bottomRight = {
    x: bottomLeft.x + topRight.x - topLeft.x,
    y: bottomLeft.y + topRight.y - topLeft.y,
  };
  const corners = [topLeft, bottomLeft, bottomRight, topRight];
  const offset = ((quarterTurns % 4) + 4) % 4;
  return [corners[(4 - offset) % 4], corners[(5 - offset) % 4], corners[(7 - offset) % 4]];
}
