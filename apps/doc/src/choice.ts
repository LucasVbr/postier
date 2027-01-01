// One demo at a time: the address keeps the choice. Without JavaScript, they are all on the page.
const demos = [...document.querySelectorAll<HTMLElement>('.demos > section')];
function choose() {
  const wanted = demos.find(({id}) => id === location.hash.slice(1)) ?? demos[0];
  for (const demo of demos) demo.hidden = demo !== wanted;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.demos nav a')) {
    if (link.hash === `#${wanted?.id}`) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  dispatchEvent(new Event('demo'));
}
if (demos.length > 0) {
  addEventListener('hashchange', choose);
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.demos nav a')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      history.replaceState(null, '', link.hash);
      choose();
    });
  }
  // The same demo in the other language
  for (const other of document.querySelectorAll<HTMLAnchorElement>('header a[hreflang]')) other.addEventListener('click', () => (other.hash = location.hash));
  choose();
  // The address points to a demo, but the menu above it must stay visible
  addEventListener('load', () => scrollTo(0, 0));
}

export {};
