# ⚽ Penalty Shootout Game

A modern, responsive, browser-based Football Penalty Shootout game built with HTML5, CSS3, Tailwind CSS CDN, and vanilla JavaScript.

## 🌟 Stage 1: Project Setup & Visual Stadium Environment

This initial release focuses on establishing the core visual architecture, atmospheric 3D-perspective football pitch, SVG stadium assets, and broadcast-style UI/HUD.

### 🏟️ Features Implemented
- **Atmospheric Stadium Environment**:
  - High-intensity stadium floodlights with dynamic lens flares and volumetric light beams.
  - Layered crowd bleachers with banner boards and subtle ambient animations.
  - Realistic perspective pitch with alternating lawn mow patterns and official penalty box chalk lines.
  - True-to-life 3D goalpost with cylindrical posts, depth netting mesh, and net depth shadow.
  - Realistic 32-panel football resting right on the chalked penalty spot with contact ambient occlusion shadow.
  - Goalkeeper character in dynamic ready stance with animated breathing idle state.
- **Broadcast-Grade HUD & Scoreboard**:
  - Top tournament scoreboard with shootout dot indicators (5 attempts per team).
  - Round counter, speed/accuracy target indicator placeholders, and live match clock.
  - HUD control buttons: Audio toggle, Pause, and Camera angle preview.
- **Main Menu & Navigation**:
  - Neon/gold branded title header: **PENALTY SHOOTOUT**.
  - Interactive game mode selection: **Play Match**, **Practice Mode**, and **Challenge Mode**.
  - Sound toggle with persistent UI indicator.
  - How-To-Play Instructions modal detailing future strike mechanics, target zones, and wind physics.
- **Pure Vector & Native Tech**:
  - Zero external raster images or heavy npm packages.
  - Fully responsive across desktop, tablet, and mobile orientations.

---

## 📁 File Structure
```
├── index.html   # Main HTML structure, SVG stadium elements, HUD, and Menu
├── style.css    # Custom 3D perspective, grass shaders, animations, and net styles
├── script.js    # UI navigation, modal controls, audio toggle, and mode selection
└── README.md    # Project overview and documentation
```

---

## 🚀 How to Run
1. Open `index.html` in any modern web browser (Chrome, Edge, Firefox, Safari).
2. Or serve using any static web server:
   ```bash
   npx serve .
   ```
