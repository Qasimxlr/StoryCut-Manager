/**
 * Modules index - re-export all modules
 */
const fileUtils = require('../utils/fileUtils');
const logger = require('../utils/logger');
const videoRenamer = require('../services/videoRenamer');
const promptMerger = require('../services/promptMerger');

module.exports = {
  fileUtils,
  logger,
  videoRenamer,
  promptMerger
};
