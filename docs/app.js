const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const autoplay = () => !reducedMotion.matches && !navigator.connection?.saveData;

// Each player remembers the visitor's choice even when scrolled out of view.
function visibilityPlayback(element, videos, reflect = () => {}) {
  let visible = !('IntersectionObserver' in window);
  let enabled = autoplay();

  function sync() {
    const shouldPlay = enabled && visible && !document.hidden;
    videos.forEach(video => {
      if (shouldPlay) {
        video.play().catch(error => {
          if (error.name === 'NotAllowedError') {
            enabled = false;
            sync();
          }
        });
      } else {
        video.pause();
      }
    });
    reflect(shouldPlay);
  }

  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      enabled = false;
      sync();
    }
  });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.25;
      sync();
    }, { threshold: [0, 0.25] });
    observer.observe(element);
  }
  sync();
  return {
    sync,
    toggle() {
      enabled = videos.every(video => video.paused);
      sync();
    }
  };
}

function setupTeaser() {
  const film = document.querySelector('.film');
  const clips = Array.from(film.querySelectorAll('video'));
  const button = document.querySelector('.reel-toggle');
  button.hidden = false;
  clips.forEach(video => { video.muted = true; });
  const playback = visibilityPlayback(film, clips, playing => {
    button.classList.toggle('playing', playing);
    button.title = playing ? 'Pause previews' : 'Play previews';
    button.setAttribute('aria-label', button.title);
  });
  button.addEventListener('click', playback.toggle);

  const teaser = film.closest('figure');
  const policies = teaser.querySelector('.policies');
  teaser.querySelector('.reel-label').hidden = true;
  teaser.querySelector('.reel-hint').hidden = false;
  policies.hidden = false;
  const choices = policies.querySelectorAll('button');
  choices.forEach(choice => choice.addEventListener('click', () => {
    teaser.dataset.policy = choice.dataset.policy;
    choices.forEach(item => item.setAttribute('aria-pressed', item === choice));
  }));
}

function setupNavigation() {
  const menu = document.querySelector('.menu');
  const links = document.querySelector('#links');
  const items = Array.from(links.querySelectorAll('a'));
  const sections = items.map(a => document.querySelector(a.hash));
  const open = () => menu.getAttribute('aria-expanded') === 'true';
  const close = () => menu.setAttribute('aria-expanded', 'false');
  menu.hidden = false;
  menu.addEventListener('click', () => menu.setAttribute('aria-expanded', !open()));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && open()) {
      close();
      menu.focus();
    }
  });
  document.addEventListener('focusin', event => {
    if (!links.contains(event.target) && !menu.contains(event.target)) close();
  });

  let active;
  function markSection() {
    let current;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= 136) current = items[i];
    });
    if (window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2) {
      current = items[items.length - 1];
    }
    if (current === active) return;
    active?.removeAttribute('aria-current');
    current?.setAttribute('aria-current', 'location');
    active = current;
  }
  window.addEventListener('scroll', markSection, { passive: true });
  window.addEventListener('resize', markSection);
  markSection();
}

function formatTime(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

function setupComparison(article) {
  const player = article.querySelector('.player');
  const video = player.querySelector('video');
  const task = article.querySelector('h4').textContent;
  const views = article.dataset.views.split(' ');
  let angle = views[0];

  player.append(document.querySelector('#controls').content.cloneNode(true));
  const play = player.querySelector('.play');
  const time = player.querySelector('.time');
  const timeline = player.querySelector('.timeline');
  const speed = player.querySelector('.speed select');
  time.textContent = '0:00';
  const cameras = player.querySelector('.cameras');
  const expand = player.querySelector('.expand');
  video.controls = false;
  video.muted = true;
  player.classList.add('enhanced');

  let resumeTime = 0;
  let cachedView = null;
  const playback = visibilityPlayback(video, [video]);

  function showPlayState() {
    play.classList.toggle('playing', !video.paused);
    play.title = video.paused ? 'Play' : 'Pause';
    play.setAttribute('aria-label', play.title);
  }

  function updateTime() {
    if (!Number.isFinite(video.duration)) return;
    timeline.disabled = false;
    const current = video.currentTime;
    timeline.max = video.duration;
    timeline.value = current;
    timeline.style.setProperty('--played', (current / video.duration) * 100 + '%');
    time.textContent = formatTime(current) + ' / ' + formatTime(video.duration);
    timeline.setAttribute('aria-valuetext', current.toFixed(1) + ' of ' + video.duration.toFixed(1) + ' seconds');
  }

  function loadView(newAngle) {
    if (!timeline.disabled) resumeTime = video.currentTime;
    if (cachedView) {
      URL.revokeObjectURL(cachedView);
      cachedView = null;
      video.removeAttribute('src');
    }
    angle = newAngle;
    video.removeAttribute('poster');
    video.preload = 'auto';
    const base = 'media/' + article.dataset.task + '/az' + angle;
    for (const source of video.querySelectorAll('source')) {
      source.src = base + '.' + source.type.split('/')[1];
    }
    video.querySelector('a').href = base + '.mp4';
    video.querySelector('a').textContent = 'Download the ' + task + ' comparison';
    video.setAttribute('aria-label', task + ' at ' + angle + '°. MVR on the left, DRAVS on the right.');
    timeline.disabled = true;
    video.load();
    playback.sync();
  }

  function renderCameras() {
    views.sort((a, b) => a - b);
    for (const view of views) {
      const item = document.createElement(views.length === 1 ? 'span' : 'button');
      item.textContent = view + '°';
      item.title = 'Camera angle ' + view + '°';
      if (views.length > 1) item.setAttribute('aria-label', item.title);
      cameras.append(item);
      if (views.length === 1) continue;
      item.type = 'button';
      item.setAttribute('aria-pressed', view === angle);
      item.addEventListener('click', () => {
        if (angle === view) return;
        cameras.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
        item.setAttribute('aria-pressed', 'true');
        loadView(view);
      });
    }
  }

  video.addEventListener('loadedmetadata', async () => {
    // Some static servers ignore byte ranges. A local blob lets the browser seek
    // within these short clips even when the server only sends entire files.
    const src = video.currentSrc;
    if (src.startsWith('http') && video.seekable.length && video.seekable.end(0) === 0) {
      try {
        const response = await fetch(src, { cache: 'force-cache' });
        if (response.ok) {
          const clip = await response.blob();
          if (src !== video.currentSrc) return;
          cachedView = URL.createObjectURL(clip);
          video.src = cachedView;
          playback.sync();
          return;
        }
      } catch {
        // Native playback is still available if the server rejects the fetch.
      }
      if (src !== video.currentSrc) return;
    }
    if (resumeTime > 0) video.currentTime = Math.min(resumeTime, Math.max(0, video.duration - 0.01));
    video.playbackRate = Number(speed.value);
    updateTime();
    playback.sync();
  });
  video.addEventListener('play', showPlayState);
  video.addEventListener('pause', showPlayState);
  video.addEventListener('click', playback.toggle);
  video.addEventListener('timeupdate', updateTime);
  play.addEventListener('click', playback.toggle);
  timeline.addEventListener('input', () => {
    if (video.readyState >= 1) video.currentTime = Number(timeline.value);
    updateTime();
  });
  speed.addEventListener('change', () => { video.playbackRate = Number(speed.value); });

  if (document.fullscreenEnabled) {
    expand.addEventListener('click', async () => {
      if (document.fullscreenElement === player) await document.exitFullscreen();
      else await player.requestFullscreen();
    });
    document.addEventListener('fullscreenchange', () => {
      expand.setAttribute('aria-label', document.fullscreenElement === player ? 'Exit full screen' : 'Full screen');
    });
  } else if (video.webkitEnterFullscreen) {
    expand.addEventListener('click', () => video.webkitEnterFullscreen());
  } else {
    expand.remove();
  }

  renderCameras();
  updateTime();
  showPlayState();
}

setupNavigation();
setupTeaser();
document.querySelectorAll('.comparisons article').forEach(setupComparison);

// The two trials start from the same scene in the paper's Push experiment.
const example = document.querySelector('.push');
const outcomes = example.querySelector('.outcomes');
const views = example.querySelectorAll('img');
const observation = example.querySelector('figcaption span');
const miss = observation.textContent;
const missAlt = views[0].alt;
outcomes.hidden = false;
for (const button of outcomes.querySelectorAll('button')) {
  button.addEventListener('click', () => {
    const success = button.dataset.outcome === 'success';
    const prefix = success ? 'success' : 'view';
    outcomes.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    views[0].src = 'media/push/' + prefix + '-0.png';
    views[1].src = 'media/push/' + prefix + '-90.png';
    views[0].alt = success ? 'The red block reaches the green target.' : missAlt;
    observation.textContent = success
      ? 'At 0°, the red block reaches the green target. At 90°, the successful push looks much like the failed one.'
      : miss;
  });
}

const copy = document.querySelector('#copy');
const citation = document.querySelector('#bibtex');
let resetCopy;
copy.hidden = false;
copy.addEventListener('click', async () => {
  const label = copy.querySelector('span');
  try {
    await navigator.clipboard.writeText(citation.textContent);
    label.textContent = 'Copied';
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(citation);
    label.textContent = 'Selected';
  }
  clearTimeout(resetCopy);
  resetCopy = setTimeout(() => { label.textContent = 'Copy'; }, 2200);
});
