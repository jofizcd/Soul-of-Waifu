export interface PetBox {
  x: number;
  y: number;
  width: number;
  height: number;
}
export function cursorInsidePetBox(
  cursorX: number,
  cursorY: number,
  box: PetBox,
  margin = 0,
): boolean {
  if (!Number.isFinite(cursorX) || !Number.isFinite(cursorY)) return false;
  if (!(box.width > 0) || !(box.height > 0)) return false;
  return (
    cursorX >= box.x - margin &&
    cursorX <= box.x + box.width + margin &&
    cursorY >= box.y - margin &&
    cursorY <= box.y + box.height + margin
  );
}
