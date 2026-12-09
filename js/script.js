const menuToggle = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.primary-navigation');

if (menuToggle && navigation) {
    menuToggle.addEventListener('click', () => {
        const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
        menuToggle.setAttribute('aria-expanded', String(!isOpen));
        menuToggle.setAttribute('aria-label', isOpen ? 'Open navigation' : 'Close navigation');
        navigation.classList.toggle('is-open', !isOpen);
    });

    navigation.addEventListener('click', (event) => {
        if (event.target.closest('a')) {
            menuToggle.setAttribute('aria-expanded', 'false');
            menuToggle.setAttribute('aria-label', 'Open navigation');
            navigation.classList.remove('is-open');
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
            menuToggle.setAttribute('aria-expanded', 'false');
            menuToggle.setAttribute('aria-label', 'Open navigation');
            navigation.classList.remove('is-open');
            menuToggle.focus();
        }
    });
}

document.querySelectorAll('.timeline-trigger, .achievement-card, .project-action').forEach((button) => {
    button.addEventListener('click', () => {
        const isExpanded = button.getAttribute('aria-expanded') === 'true';
        const detail = document.getElementById(button.getAttribute('aria-controls'));

        if (!detail) {
            return;
        }

        button.setAttribute('aria-expanded', String(!isExpanded));
        detail.hidden = isExpanded;

        if (button.classList.contains('project-action')) {
            button.firstChild.textContent = isExpanded ? 'View Project ' : 'Hide Details ';
        }
    });
});

const particleContainer = document.querySelector('.particles');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (particleContainer && !reducedMotion) {
    const colors = [
        ['rgba(133, 119, 255, .85)', 'rgba(133, 119, 255, .36)'],
        ['rgba(98, 226, 245, .8)', 'rgba(98, 226, 245, .32)'],
        ['rgba(128, 158, 255, .72)', 'rgba(128, 158, 255, .3)']
    ];

    for (let index = 0; index < 18; index += 1) {
        const particle = document.createElement('span');
        const color = colors[index % colors.length];
        particle.className = 'particle';
        particle.setAttribute('aria-hidden', 'true');
        particle.style.setProperty('--particle-x', `${(index * 47 + 13) % 100}%`);
        particle.style.setProperty('--particle-y', `${(index * 61 + 17) % 100}%`);
        particle.style.setProperty('--particle-size', `${index % 4 === 0 ? 3 : 2}px`);
        particle.style.setProperty('--particle-color', color[0]);
        particle.style.setProperty('--particle-glow', color[1]);
        particle.style.setProperty('--particle-duration', `${14 + (index % 7) * 2}s`);
        particle.style.setProperty('--particle-delay', `${-((index * 3) % 18)}s`);
        particle.style.setProperty('--particle-drift', `${index % 2 === 0 ? 12 : -12}px`);
        particle.style.setProperty('--particle-opacity', `${0.2 + (index % 4) * 0.08}`);
        particleContainer.appendChild(particle);
    }
}
