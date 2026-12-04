// Optional: leave and rejoin at random intervals to look like a real player.
function randomMs(minMs, maxMs) {
  return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
}

// Calls onLeave() after a random time. Returns the timer so it can be cleared.
function scheduleLeave(minMs, maxMs, onLeave) {
  const stayTime = randomMs(minMs, maxMs);
  return { stayTime, timer: setTimeout(onLeave, stayTime) };
}

module.exports = { randomMs, scheduleLeave };
