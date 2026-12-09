# Ogtay Jamiyev — Personal Portfolio

A responsive three-page personal portfolio built with HTML, CSS, and vanilla JavaScript. It uses a dark, futuristic visual system with soft neon accents, glass-like surfaces, and restrained animated ambient lighting.

## Pages

- `index.html` — Home, introduction, profile-photo placeholder, social links, and interests.
- `about.html` — Penalty Master, a five-shot, mouse- and keyboard-controlled shootout with adaptive goalkeeping, limited-use skills, and goal-unlocked profile achievements.
- `projects.html` — Three YouTube project cards with linked thumbnails and editable description placeholders.

## Structure

```text
.
├── index.html
├── about.html
├── projects.html
├── README.md
├── css/
│   ├── styles.css
│   └── penalty.css
└── js/
    ├── game.js
    └── script.js
```

## Personalization

- Replace the profile illustration in `index.html` with a photo.
- Review each linked video and replace the editable placeholder bullet points in `projects.html` with accurate project details.
- Penalty Master logic is in `js/game.js`, its game-specific styling is in `css/penalty.css`, and unlocked achievements use the `ogtay-penalty-master-v1` localStorage key.
- Theme colors and other design tokens are defined at the top of `css/styles.css`.

The site has no build step or framework dependency. Open `index.html` locally or publish the folder with GitHub Pages. Google Fonts are loaded remotely; system-font fallbacks are included.
