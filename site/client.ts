/** What moves on the site: the size of the demos, and the diagrams */

// Each demo is shown as on a real screen, then shrunk to fit its place
const SCREENS = {computer: {screen: 1024, shown: 640}, phone: {screen: 375, shown: 375}};
let current: keyof typeof SCREENS = 'computer';

function fit(frame: HTMLIFrameElement) {
  const around = frame.parentElement!;
  const {screen, shown} = SCREENS[current];
  around.style.maxWidth = `${shown}px`;
  const scale = Math.min(1, around.clientWidth / shown);
  frame.style.width = `${screen}px`;
  frame.style.transform = `scale(${scale}) translateX(${(shown - screen) / 2}px)`;
  const page = frame.contentDocument?.documentElement;
  if (!page) return;
  frame.style.height = '0';
  const height = page.scrollHeight;
  frame.style.height = `${height}px`;
  around.style.height = `${Math.ceil(height * scale)}px`;
}

const frames = [...document.querySelectorAll('iframe')];
const fitAll = () => frames.filter(({offsetParent}) => offsetParent).forEach(fit);
for (const frame of frames) {
  frame.addEventListener('load', () => fit(frame));
  fit(frame);
}
addEventListener('resize', fitAll);

for (const input of document.querySelectorAll<HTMLInputElement>('input[name="screen"]')) {
  input.addEventListener('change', () => {
    current = input.value as keyof typeof SCREENS;
    fitAll();
  });
  if (input.checked) current = input.value as keyof typeof SCREENS;
}

// One demo at a time: the address keeps the choice. Without JavaScript, they are all on the page.
const demos = [...document.querySelectorAll<HTMLElement>('.demo')];
function choose() {
  const wanted = demos.find(({id}) => id === location.hash.slice(1)) ?? demos[0];
  for (const demo of demos) demo.hidden = demo !== wanted;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.choices a')) {
    if (link.hash === `#${wanted?.id}`) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  fitAll();
}
if (demos.length > 0) {
  addEventListener('hashchange', choose);
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.choices a')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      history.replaceState(null, '', link.hash);
      choose();
    });
  }
  // The same demo in the other language
  const other = document.querySelector<HTMLAnchorElement>('.language')!;
  other.addEventListener('click', () => (other.hash = location.hash));
  choose();
  // The address points to a demo, but the menu above it must stay visible
  addEventListener('load', () => scrollTo(0, 0));
}

// On a phone, the summary starts closed
if (innerWidth < 900) document.querySelector('.summary details')?.removeAttribute('open');

const diagrams = [...document.querySelectorAll<HTMLElement>('.mermaid')].map((element) => ({element, source: element.textContent!}));
if (diagrams.length > 0) {
  const {default: mermaid} = await import('mermaid');
  const night = matchMedia('(prefers-color-scheme: dark)');
  const draw = async () => {
    const probe = document.body.appendChild(document.createElement('i'));
    const color = (name: string) => {
      probe.style.color = `var(--pastel-${name})`;
      return getComputedStyle(probe).color;
    };
    const [surface, ink, accent, background] = [color('surface'), color('ink'), color('accent'), color('background')];
    probe.remove();
    mermaid.initialize({
      startOnLoad: false, theme: 'base', look: 'classic', fontFamily: getComputedStyle(document.body).fontFamily,
      themeVariables: {darkMode: night.matches, primaryColor: surface, primaryTextColor: ink, primaryBorderColor: accent, lineColor: accent, edgeLabelBackground: background, textColor: ink},
    });
    await document.fonts.ready;
    for (const [i, {element, source}] of diagrams.entries()) {
      try {
        element.innerHTML = (await mermaid.render(`diagram-${i}`, source)).svg;
        element.dataset.drawn = '';
      } catch (error) {
        console.error(error);
      }
    }
  };
  night.addEventListener('change', draw);
  await draw();
}

export {};
