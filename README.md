# Ogtay Jamiyev — Personal Portfolio

A responsive three-page personal portfolio built with HTML, CSS, and vanilla JavaScript. It uses a dark, futuristic visual system with soft neon accents, glass-like surfaces, and restrained animated ambient lighting.

## Pages

- `index.html` — Home, introduction, profile-photo placeholder, social links, and interests.
- `about.html` — SERVER CATCHER, a canvas arcade game with keyboard, mouse, and touch controls, collectible power-ups, and score-unlocked profile achievements.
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
│   └── server-catcher.css
└── js/
    ├── server-catcher-engine.js
    ├── server-catcher.js
    └── script.js
```

## Personalization

- Replace the profile illustration in `index.html` with a photo.
- Review each linked video and replace the editable placeholder bullet points in `projects.html` with accurate project details.
- SERVER CATCHER's simulation is in `js/server-catcher-engine.js`, its canvas/UI controller is in `js/server-catcher.js`, and its game styling is in `css/server-catcher.css`. High scores are saved under the `server-catcher-v1` localStorage key; achievement unlocks reset each run and are not persisted.
- Theme colors and other design tokens are defined at the top of `css/styles.css`.

The site has no build step or framework dependency. Open `index.html` locally or publish the folder with GitHub Pages. Google Fonts are loaded remotely; system-font fallbacks are included.
