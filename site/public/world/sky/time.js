// The time, the season, the moon and the danger in the scene. It follows the visitor's own clock.
import { wrap } from '../numbers.js';

const SUNRISE_MINUTE = 345;
const SUNSET_MINUTE = 1110;

// 0 is new and 0.5 is full, counted from the new moon of 2000-01-06 18:14 UTC.
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const LUNAR_MONTH_DAYS = 29.530588;
const DAY_MS = 86400000;

export function minutesToday() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
}

// 0 winter, 1 spring, 2 summer, 3 autumn.
export function currentSeason() {
  const month = new Date().getMonth();
  return Math.floor(((month + 1) % 12) / 3);
}

export function moonPhase() {
  return wrap((Date.now() - KNOWN_NEW_MOON) / DAY_MS / LUNAR_MONTH_DAYS, 1);
}

export function isFullMoon() {
  return Math.abs(moonPhase() - .5) < .035;
}

export function isNight() {
  const minute = minutesToday();
  return minute < SUNRISE_MINUTE || minute > SUNSET_MINUTE;
}

// A storm means that the server cannot be reached.
export function isStormy() {
  return document.documentElement.dataset.sky === 'unavailable';
}

// Hostile mobs come out and villagers go home.
export function isDangerous() {
  return isNight() || isStormy();
}
