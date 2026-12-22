// The show kit's test page: plays the sample show from src/three/showDemo.ts and
// fires each effect on its own. See vite.config.ts beside this file for how to run it.
import { prefersCalm } from '../../src/three/director';
import { showDemo, type BurstName, type ShowDemo } from '../../src/three/showDemo';
import { webglOk } from '../../src/three/stage';

const $ = (id: string) => document.getElementById(id)!;
const status = (s: string) => ($('status').textContent = s);
const ENDED = { played: 'Played to the end', skipped: 'Skipped', capped: 'Cut at the three second cap', closed: 'Closed' };

if (!webglOk()) {
  $('nogl').style.display = 'grid';
  status('No 3D here.');
} else {
  const demo = showDemo($('stage'));
  // For the checks that drive this page from a script.
  (window as unknown as { __show: ShowDemo }).__show = demo;
  let calm = prefersCalm();
  const paint = () => {
    $('calm').setAttribute('aria-pressed', String(calm));
    status(`Ready. The ${calm ? 'calmer' : 'full'} show runs ${demo.length(calm).toFixed(1)} s.`);
  };
  paint();

  $('play').addEventListener('click', async () => {
    const t0 = performance.now();
    status('Playing…');
    $('hint').classList.add('on');
    const how = await demo.play();
    $('hint').classList.remove('on');
    status(`${ENDED[how]} after ${((performance.now() - t0) / 1000).toFixed(1)} s. The next question would show now.`);
  });
  $('calm').addEventListener('click', () => {
    calm = !calm;
    demo.setCalm(calm);
    paint();
  });
  const FX: [BurstName, string][] = [
    ['stars', 'Star burst'],
    ['sparkles', 'Sparkles'],
    ['confetti', 'Confetti'],
    ['dust', 'Dust'],
    ['rain', 'Confetti rain'],
  ];
  for (const [name, label] of FX) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => demo.fire(name));
    $('fx').append(b);
  }
}
