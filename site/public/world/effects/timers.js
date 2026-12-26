// Things that happen a little later. They wait in the scene's own time.
const timers = [];

export function after(seconds, action) {
  timers.push({ secondsLeft: seconds, action });
}

export function runTimers(seconds) {
  for (let i = timers.length - 1; i >= 0; i--) {
    timers[i].secondsLeft -= seconds;
    if (timers[i].secondsLeft > 0) continue;
    timers[i].action();
    timers.splice(i, 1);
  }
}
