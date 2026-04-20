/**
 * Prompt Folder Merger Service
 * Detects story folders, finds prompt clips, merges them using ffmpeg,
 * renames with titles, and cleans up processed folders
 */
const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');
const fileUtils = require('../utils/fileUtils');
const logger = require('../utils/logger');

const promptMerger = {
  /**
   * Parse the prompt text file to extract story titles and prompts
   * Format:
   * TITLE: Whale Song
   * Story 145 - prompt 1: ...
   * Story 145 - prompt 2: ...
   * TITLE: Octopus Arms
   * Story 146 - prompt 1: ...
   */
  parsePromptFile(filePath) {
    const lines = fileUtils.readTextLines(filePath);
    const stories = {};
    let currentTitle = null;

    for (const line of lines) {
      const trimmed = line.trim();

      // Check for TITLE line
      const titleMatch = trimmed.match(/^TITLE:\s*(.+)$/i);
      if (titleMatch) {
        currentTitle = titleMatch[1].trim();
        continue;
      }

      // Check for Story line: "Story 145 - prompt 1: ..."
      const storyMatch = trimmed.match(/^Story\s+(\d+)\s*-\s*prompt\s+(\d+)/i);
      if (storyMatch) {
        const storyNum = parseInt(storyMatch[1]);
        const promptNum = parseInt(storyMatch[2]);

        if (!stories[storyNum]) {
          stories[storyNum] = {
            number: storyNum,
            title: currentTitle || `Story_${storyNum}`,
            prompts: []
          };
        }

        // Update title if we have one
        if (currentTitle && stories[storyNum].title === `Story_${storyNum}`) {
          stories[storyNum].title = currentTitle;
        }

        stories[storyNum].prompts.push(promptNum);
      }
    }

    return stories;
  },

  /**
   * Detect story number from folder name
   */
  detectStoryNumber(folderName) {
    // Match patterns like "Story 145", "Story_145", "story145"
    const match = folderName.match(/story[_\s]*(\d+)/i);
    return match ? parseInt(match[1]) : null;
  },

  /**
   * Find prompt video files in a folder
   * Returns sorted array of { promptNumber, filename, fullPath }
   */
  findPromptVideos(folderPath) {
    const files = fs.readdirSync(folderPath);
    const promptVideos = [];

    for (const file of files) {
      const fullPath = path.join(folderPath, file);
      if (!fs.statSync(fullPath).isFile()) continue;
      if (!fileUtils.isVideo(file)) continue;

      // Match prompt pattern: prompt_2 or prompt_3 etc.
      const promptMatch = file.match(/prompt[_\s]*(\d+)/i);
      if (promptMatch) {
        promptVideos.push({
          promptNumber: parseInt(promptMatch[1]),
          filename: file,
          fullPath: fullPath
        });
      }
    }

    // Sort by prompt number
    promptVideos.sort((a, b) => a.promptNumber - b.promptNumber);
    return promptVideos;
  },

  /**
   * Scan the main folder and match with prompt file
   */
  async scan(mainFolder, promptFile) {
    logger.info(`Scanning: mainFolder=${mainFolder}, promptFile=${promptFile}`, 'merger');

    if (!mainFolder || !fs.existsSync(mainFolder)) {
      return { success: false, error: 'Main folder does not exist' };
    }
    if (!promptFile || !fs.existsSync(promptFile)) {
      return { success: false, error: 'Prompt file does not exist' };
    }

    const stories = this.parsePromptFile(promptFile);
    const subfolders = fs.readdirSync(mainFolder)
      .filter(f => fs.statSync(path.join(mainFolder, f)).isDirectory());

    const matches = [];
    const unmatched = [];

    for (const folder of subfolders) {
      const storyNum = this.detectStoryNumber(folder);
      if (storyNum && stories[storyNum]) {
        const promptVideos = this.findPromptVideos(path.join(mainFolder, folder));
        matches.push({
          storyNumber: storyNum,
          folderName: folder,
          title: stories[storyNum].title,
          promptCount: promptVideos.length,
          prompts: promptVideos.map(p => ({
            number: p.promptNumber,
            filename: p.filename
          }))
        });
      } else {
        unmatched.push({
          folderName: folder,
          storyNumber: storyNum,
          reason: storyNum ? 'No matching story in prompt file' : 'Could not detect story number'
        });
      }
    }

    logger.info(`Scan complete: ${matches.length} matches, ${unmatched.length} unmatched`, 'merger');

    return {
      success: true,
      matches,
      unmatched,
      totalStories: Object.keys(stories).length,
      totalFolders: subfolders.length
    };
  },

  /**
   * Preview merge operations
   */
  async preview(mainFolder, promptFile) {
    const scanResult = await this.scan(mainFolder, promptFile);
    if (!scanResult.success) return scanResult;

    const previews = scanResult.matches.map(match => {
      const sanitizedTitle = fileUtils.sanitizeFilename(match.title);
      return {
        ...match,
        outputName: `${sanitizedTitle}.mp4`,
        outputPath: path.join(mainFolder, `${sanitizedTitle}.mp4`)
      };
    });

    return {
      success: true,
      previews,
      unmatched: scanResult.unmatched
    };
  },

  /**
   * Merge videos using ffmpeg concat demuxer
   */
  mergeVideos(inputFiles, outputPath) {
    return new Promise((resolve, reject) => {
      // Create concat file list
      const concatDir = path.dirname(outputPath);
      const concatFile = path.join(concatDir, `.concat_list_${Date.now()}.txt`);

      const concatContent = inputFiles
        .map(f => `file '${f.replace(/'/g, "'\\''")}'`)
        .join('\n');

      fs.writeFileSync(concatFile, concatContent, 'utf-8');

      // Use ffmpeg concat demuxer for fast, lossless concatenation
      const args = [
        '-f', 'concat',
        '-safe', '0',
        '-i', concatFile,
        '-c', 'copy',
        '-y',
        outputPath
      ];

      const ffmpeg = spawn('ffmpeg', args);
      let stderr = '';

      ffmpeg.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      ffmpeg.on('close', (code) => {
        // Clean up concat file
        try { fs.unlinkSync(concatFile); } catch (e) { }

        if (code === 0) {
          resolve({ success: true });
        } else {
          reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-500)}`));
        }
      });

      ffmpeg.on('error', (err) => {
        try { fs.unlinkSync(concatFile); } catch (e) { }
        reject(new Error(`FFmpeg spawn error: ${err.message}`));
      });
    });
  },

  /**
   * Execute the full merge process
   */
  async merge(mainFolder, promptFile, abortController, onProgress) {
    logger.info('Starting merge process', 'merger');

    const previewResult = await this.preview(mainFolder, promptFile);
    if (!previewResult.success) return previewResult;

    const { previews } = previewResult;
    const results = { merged: [], errors: [], skipped: [] };
    let completed = 0;

    for (const item of previews) {
      // Check abort
      if (abortController?.aborted) {
        logger.warn('Merge aborted by user', 'merger');
        return { success: true, aborted: true, ...results, completed };
      }

      const folderPath = path.join(mainFolder, item.folderName);
      const promptVideos = this.findPromptVideos(folderPath);

      if (promptVideos.length === 0) {
        results.skipped.push({ story: item.storyNumber, reason: 'No prompt videos found' });
        logger.warn(`Skipped Story ${item.storyNumber}: No prompt videos`, 'merger');
        completed++;
        continue;
      }

      onProgress?.({
        phase: 'merging',
        current: completed + 1,
        total: previews.length,
        percent: Math.round(((completed) / previews.length) * 100),
        story: item.storyNumber,
        title: item.title,
        status: `Merging Story ${item.storyNumber}: ${item.title}`
      });

      try {
        const inputFiles = promptVideos.map(p => p.fullPath);
        const sanitizedTitle = fileUtils.sanitizeFilename(item.title);
        const outputName = fileUtils.getUniqueFilename(mainFolder, sanitizedTitle, '.mp4');
        const outputPath = path.join(mainFolder, outputName);

        logger.info(`Merging ${inputFiles.length} clips for Story ${item.storyNumber}`, 'merger');

        await this.mergeVideos(inputFiles, outputPath);

        // Delete the processed subfolder
        onProgress?.({
          phase: 'cleaning',
          current: completed + 1,
          total: previews.length,
          percent: Math.round(((completed + 0.8) / previews.length) * 100),
          story: item.storyNumber,
          title: item.title,
          status: `Cleaning up Story ${item.storyNumber}`
        });

        fileUtils.deleteFolder(folderPath);
        logger.success(`Merged & cleaned: Story ${item.storyNumber} → ${outputName}`, 'merger');

        results.merged.push({
          storyNumber: item.storyNumber,
          title: item.title,
          outputFile: outputName,
          clipCount: inputFiles.length
        });
      } catch (err) {
        results.errors.push({
          storyNumber: item.storyNumber,
          title: item.title,
          error: err.message
        });
        logger.error(`Failed to merge Story ${item.storyNumber}`, err, 'merger');
      }

      completed++;
      onProgress?.({
        phase: 'progress',
        current: completed,
        total: previews.length,
        percent: Math.round((completed / previews.length) * 100),
        story: item.storyNumber,
        title: item.title,
        status: `Completed Story ${item.storyNumber}`
      });
    }

    logger.success(`Merge complete: ${results.merged.length} merged, ${results.errors.length} errors, ${results.skipped.length} skipped`, 'merger');

    return {
      success: true,
      aborted: false,
      merged: results.merged,
      errors: results.errors,
      skipped: results.skipped,
      completed
    };
  }
};

module.exports = promptMerger;
