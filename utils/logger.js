/**
 * Logger utility for tracking operations and errors
 */
const logs = {
  renamer: [],
  merger: []
};

function timestamp() {
  return new Date().toISOString().replace('T', ' ').replace('Z', '');
}

const logger = {
  info(message, section = 'general') {
    const entry = `[${timestamp()}] [INFO] ${message}`;
    console.log(entry);
    if (logs[section]) logs[section].push(entry);
  },

  warn(message, section = 'general') {
    const entry = `[${timestamp()}] [WARN] ${message}`;
    console.warn(entry);
    if (logs[section]) logs[section].push(entry);
  },

  error(message, error = null, section = 'general') {
    const errMsg = error ? ` | ${error.message || error}` : '';
    const entry = `[${timestamp()}] [ERROR] ${message}${errMsg}`;
    console.error(entry);
    if (logs[section]) logs[section].push(entry);
  },

  success(message, section = 'general') {
    const entry = `[${timestamp()}] [SUCCESS] ${message}`;
    console.log(entry);
    if (logs[section]) logs[section].push(entry);
  },

  getLog(section) {
    const entries = logs[section] || [];
    return `StoryCut Manager - ${section.toUpperCase()} Log\n` +
      `Generated: ${timestamp()}\n` +
      `${'='.repeat(60)}\n\n` +
      entries.join('\n');
  },

  clear(section) {
    if (logs[section]) logs[section] = [];
  }
};

module.exports = logger;
