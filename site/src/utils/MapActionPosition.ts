interface Point {
  x: number;
  y: number;
}

export function getMapActionPosition(
  mapSize: Point,
  point: Point,
  actionSize: Point,
  thumbnailCorners?: [Point, Point, Point],
): Point {
  let visible = point.x >= 0 && point.x <= mapSize.x && point.y >= 0 && point.y <= mapSize.y;
  let desiredTop = point.y - 20;
  const desiredLeft = thumbnailCorners ? point.x - actionSize.x / 2 : point.x + 8;
  const left = Math.max(4, Math.min(desiredLeft, mapSize.x - actionSize.x - 4));

  if (thumbnailCorners) {
    const [topLeft, bottomLeft, topRight] = thumbnailCorners;
    const corners = [
      topLeft, bottomLeft,
      { x: bottomLeft.x + topRight.x - topLeft.x, y: bottomLeft.y + topRight.y - topLeft.y },
      topRight,
    ];
    const xs = corners.map(corner => corner.x);
    const ys = corners.map(corner => corner.y);
    const bottom = Math.max(...ys);
    visible = Math.max(...xs) >= 0 && Math.min(...xs) <= mapSize.x
      && bottom >= 0 && Math.min(...ys) <= mapSize.y;
    const edgeHeights: number[] = [];
    for (let i = 0; i < corners.length; i++) {
      const start = corners[i];
      const end = corners[(i + 1) % corners.length];
      const minX = Math.max(left, Math.min(start.x, end.x));
      const maxX = Math.min(left + actionSize.x, Math.max(start.x, end.x));
      if (minX > maxX) continue;
      if (start.x === end.x) {
        edgeHeights.push(start.y, end.y);
      } else {
        for (const x of [minX, maxX]) {
          edgeHeights.push(start.y + (end.y - start.y) * (x - start.x) / (end.x - start.x));
        }
      }
    }
    desiredTop = (edgeHeights.length ? Math.max(...edgeHeights) : bottom) + 2;
  }

  if (!visible) return { x: point.x + 8, y: point.y - 20 };
  return {
    x: left,
    y: Math.max(4, Math.min(desiredTop, mapSize.y - actionSize.y - 4)),
  };
}
