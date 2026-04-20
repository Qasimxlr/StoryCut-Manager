/**
 * File utility helpers
 */
const fs = require('fs');
const path = require('path');

// Common video extensions
const VIDEO_EXTENSIONS = [
  '.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv',
  '.webm', '.m4v', '.mpg', '.mpeg', '.3gp', '.ts'
];

// Junk file patterns
const JUNK_PATTERNS = [
  /^\.DS_Store$/i,
  /^Thumbs\.db$/i,
  /^desktop\.ini$/i,
  /^\.Spotlight/i,
  /^\.Trashes$/i,
  /^\._/,
  /\.tmp$/i,
  /\.temp$/i,
  /\.bak$/i,
  /\.swp$/i,
  /~$/
];

const fileUtils = {
  /**
   * Check if a file is a video
   */
  isVideo(filename) {
    const ext = path.extname(filename).toLowerCase();
    return VIDEO_EXTENSIONS.includes(ext);
  },

  /**
   * Check if file is junk
   */
  isJunk(filename) {
    return JUNK_PATTERNS.some(p => p.test(filename));
  },

  /**
   * Sanitize filename by removing invalid characters
   */
  sanitizeFilename(name) {
    // Remove characters invalid on Windows/Mac/Linux
    let sanitized = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '');
    // Remove leading/trailing dots and spaces
    sanitized = sanitized.replace(/^[\s.]+|[\s.]+$/g, '');
    // Collapse multiple spaces
    sanitized = sanitized.replace(/\s+/g, ' ');
    // Limit length
    if (sanitized.length > 200) {
      sanitized = sanitized.substring(0, 200);
    }
    return sanitized || 'Untitled';
  },

  /**
   * Get unique filename if duplicate exists
   */
  getUniqueFilename(dir, baseName, ext) {
    let fullPath = path.join(dir, `${baseName}${ext}`);
    if (!fs.existsSync(fullPath)) return `${baseName}${ext}`;

    let counter = 1;
    while (fs.existsSync(path.join(dir, `${baseName} (${counter})${ext}`))) {
      counter++;
    }
    return `${baseName} (${counter})${ext}`;
  },

  /**
   * Get all video files in a directory, sorted naturally
   */
  getVideoFiles(dirPath) {
    if (!fs.existsSync(dirPath)) return [];
    const files = fs.readdirSync(dirPath);
    return files
      .filter(f => {
        const fullPath = path.join(dirPath, f);
        return fs.statSync(fullPath).isFile() && this.isVideo(f);
      })
      .sort((a, b) => {
        // Natural sort: extract numbers for comparison
        const numA = a.match(/(\d+)/);
        const numB = b.match(/(\d+)/);
        if (numA && numB) {
          return parseInt(numA[1]) - parseInt(numB[1]);
        }
        return a.localeCompare(b);
      });
  },

  /**
   * Read text file lines
   */
  readTextLines(filePath) {
    if (!fs.existsSync(filePath)) return [];
    const content = fs.readFileSync(filePath, 'utf-8');
    return content.split(/\r?\n/).filter(line => line.trim().length > 0);
  },

  /**
   * Delete subfolders, txt files, and junk from a directory
   */
  cleanFolder(dirPath) {
    const items = fs.readdirSync(dirPath);
    const deleted = [];

    for (const item of items) {
      const fullPath = path.join(dirPath, item);
      const stat = fs.statSync(fullPath);

      if (stat.isDirectory()) {
        fs.rmSync(fullPath, { recursive: true, force: true });
        deleted.push({ name: item, type: 'folder' });
      } else if (path.extname(item).toLowerCase() === '.txt') {
        fs.unlinkSync(fullPath);
        deleted.push({ name: item, type: 'txt' });
      } else if (this.isJunk(item)) {
        fs.unlinkSync(fullPath);
        deleted.push({ name: item, type: 'junk' });
      }
    }

    return deleted;
  },

  /**
   * Delete a folder recursively
   */
  deleteFolder(dirPath) {
    if (fs.existsSync(dirPath)) {
      fs.rmSync(dirPath, { recursive: true, force: true });
    }
  }
};

module.exports = fileUtils;
