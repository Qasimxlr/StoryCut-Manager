/**
 * Video Renamer Service
 * Renames video files in a folder based on titles from a text file
 */
const fs = require('fs');
const path = require('path');
const fileUtils = require('../utils/fileUtils');
const logger = require('../utils/logger');

const videoRenamer = {
  /**
   * Preview the rename operations without executing
   */
  async preview(folderPath, textFilePath) {
    logger.info(`Preview: folder=${folderPath}, textFile=${textFilePath}`, 'renamer');

    if (!folderPath || !fs.existsSync(folderPath)) {
      return { success: false, error: 'Selected folder does not exist' };
    }
    if (!textFilePath || !fs.existsSync(textFilePath)) {
      return { success: false, error: 'Selected text file does not exist' };
    }

    const videos = fileUtils.getVideoFiles(folderPath);
    const titles = fileUtils.readTextLines(textFilePath);

    if (videos.length === 0) {
      return { success: false, error: 'No video files found in the selected folder' };
    }
    if (titles.length === 0) {
      return { success: false, error: 'No titles found in the selected text file' };
    }

    const mappings = [];
    const count = Math.min(videos.length, titles.length);

    for (let i = 0; i < count; i++) {
      const ext = path.extname(videos[i]);
      const sanitized = fileUtils.sanitizeFilename(titles[i].trim());
      const newName = fileUtils.getUniqueFilename(folderPath, sanitized, ext);

      mappings.push({
        original: videos[i],
        newName: newName,
        title: titles[i].trim()
      });
    }

    // List unmatched items
    const unmatchedVideos = videos.slice(count);
    const unmatchedTitles = titles.slice(count);

    logger.info(`Preview complete: ${count} matches, ${unmatchedVideos.length} unmatched videos, ${unmatchedTitles.length} unmatched titles`, 'renamer');

    return {
      success: true,
      mappings,
      unmatchedVideos,
      unmatchedTitles,
      totalVideos: videos.length,
      totalTitles: titles.length
    };
  },

  /**
   * Execute the rename operations
   */
  async execute(folderPath, textFilePath, shouldClean, onProgress) {
    logger.info(`Executing rename: folder=${folderPath}, clean=${shouldClean}`, 'renamer');

    const previewResult = await this.preview(folderPath, textFilePath);
    if (!previewResult.success) return previewResult;

    const { mappings } = previewResult;
    const results = { renamed: [], errors: [], cleaned: [] };
    let completed = 0;

    for (const mapping of mappings) {
      try {
        const oldPath = path.join(folderPath, mapping.original);
        const newPath = path.join(folderPath, mapping.newName);

        fs.renameSync(oldPath, newPath);
        results.renamed.push(mapping);
        logger.success(`Renamed: ${mapping.original} → ${mapping.newName}`, 'renamer');
      } catch (err) {
        results.errors.push({ file: mapping.original, error: err.message });
        logger.error(`Failed to rename: ${mapping.original}`, err, 'renamer');
      }

      completed++;
      onProgress?.({
        phase: 'renaming',
        current: completed,
        total: mappings.length,
        percent: Math.round((completed / mappings.length) * 100),
        file: mapping.newName
      });
    }

    // Clean folder if requested
    if (shouldClean) {
      onProgress?.({ phase: 'cleaning', current: 0, total: 0, percent: 100, file: 'Cleaning folder...' });
      try {
        results.cleaned = fileUtils.cleanFolder(folderPath);
        logger.info(`Cleaned ${results.cleaned.length} items from folder`, 'renamer');
      } catch (err) {
        logger.error('Folder cleanup error', err, 'renamer');
      }
    }

    logger.success(`Rename complete: ${results.renamed.length} renamed, ${results.errors.length} errors`, 'renamer');

    return {
      success: true,
      renamed: results.renamed.length,
      errors: results.errors,
      cleaned: results.cleaned
    };
  }
};

module.exports = videoRenamer;
