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
// The choice of a demo changes which ones are visible
addEventListener('demo', fitAll);

export {};
