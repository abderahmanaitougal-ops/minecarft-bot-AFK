const logs = [];

function addLog(message) {
  const line = `[${new Date().toLocaleTimeString()}] ${message}`;
  console.log(line);
  logs.push(line);
  if (logs.length > 300) logs.shift();
}

function getLogs() {
  return logs;
}

module.exports = { addLog, getLogs };
