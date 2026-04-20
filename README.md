# StoryCut Manager 🎬✂️

StoryCut Manager is a professional desktop application built with **Node.js** and **Electron.js** designed to automate video file management and merging workflows. It features a modern, light-themed premium UI with two main functional sections.

## 🚀 Features

### 1. Video Renamer
Automate the renaming of video files in bulk using titles provided in a text file.
*   **Sequential Renaming**: Maps lines from a text file to video files in order (Line 1 → Video 1, etc.).
*   **Intelligent Sanitization**: Automatically removes invalid characters and handles duplicate filenames.
*   **Original Extension Preservation**: Keeps the original video format while updating the name.
*   **Folder Cleanup**: Optional feature to delete subfolders, `.txt` files, and junk files after renaming.

### 2. Prompt Folder Merger
A smart system for detecting story folders, merging prompt clips, and organizing final outputs.
*   **Story Detection**: Automatically identifies story numbers from subfolder names.
*   **Prompt Clip Detection**: Detects specific segments (e.g., `prompt_1`, `prompt_2`) within story folders.
*   **FFmpeg Integration**: Merges clips in exact numeric order into a single high-quality video.
*   **Automatic Naming**: Uses `TITLE:` metadata from the prompt text file to rename the merged output.
*   **Automated Cleanup**: Deletes processed story subfolders after a successful merge to keep your workspace clean.

## 🛠️ Technology Stack
*   **Framework**: Electron.js
*   **Runtime**: Node.js
*   **Styling**: Vanilla CSS (Modern Light Theme)
*   **Processing**: FFmpeg (for video merging)
*   **Logging**: Built-in timestamped logging system for tracking operations.

## 📦 Installation & Setup

1. **Prerequisites**
    *   [Node.js](https://nodejs.org/) installed.
    *   [FFmpeg](https://ffmpeg.org/) installed and added to your system PATH (required for merging).

2. **Clone & Install**
    ```bash
    git clone https://github.com/Qasimxlr/StoryCut-Manager.git
    cd StoryCut-Manager
    npm install
    ```

3. **Run Application**
    ```bash
    npm start
    ```

## 📐 Project Structure
*   `main.js`: Electron main process and IPC handlers.
*   `services/`: Core logic for video renaming and merging.
*   `utils/`: File system helpers and logging utilities.
*   `assets/`: Icons and static assets.
*   `style.css`: Comprehensive design system.

---
Built for professional video editors and content creators.
