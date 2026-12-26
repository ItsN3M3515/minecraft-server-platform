// The scene's own clock. It only runs while the scene is moving, so animations continue where they stopped.
export const clock = {
  frameSeconds: 0,                              // how long the current frame lasts
  seconds: 0,                                   // how long the scene has been moving
};
