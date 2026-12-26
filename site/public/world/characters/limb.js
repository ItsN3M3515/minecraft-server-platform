// Draws an arm, a leg or a tail turned around the point where it hangs.
export function drawLimb(pen, part, x, y, angle) {
  drawTurned(pen, part.canvas, part, x, y, angle);
}

// The limb on the far side of the body is darker.
export function drawFarLimb(pen, part, x, y, angle) {
  drawTurned(pen, part.dark, part, x, y, angle);
}

function drawTurned(pen, canvas, part, x, y, angle) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  pen.drawImage(canvas, -part.width / 2, 0, part.width, part.height);
  pen.restore();
}
