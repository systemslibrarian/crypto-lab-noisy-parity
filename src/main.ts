import './style.css';
import { renderByHand } from './ui/panel-byhand';
import { renderAuth } from './ui/panel-auth';
import { renderBreakHB } from './ui/panel-breakhb';
import { renderHBPlusStops } from './ui/panel-hbplus-stops';
import { renderMitm } from './ui/panel-mitm';
import { renderNegative } from './ui/panel-negative';
import { renderEavesdrop } from './ui/panel-eavesdrop';
import { mountNoisyParityChallenge } from './student-challenge';

type PanelKey = 'byhand' | 'auth' | 'breakhb' | 'hbplus' | 'mitm' | 'negative' | 'eavesdrop' | 'challenge';

const renderers: Record<PanelKey, (root: HTMLElement) => void> = {
  byhand: renderByHand,
  auth: renderAuth,
  breakhb: renderBreakHB,
  hbplus: renderHBPlusStops,
  mitm: renderMitm,
  negative: renderNegative,
  eavesdrop: renderEavesdrop,
  // Mounted once, when the tab opens for the first time. A student's program survives a change of tab.
  challenge: () => { mountNoisyParityChallenge(document.getElementById('challenge') as HTMLElement); },
};

const rendered = new Set<PanelKey>();

function panelEl(key: PanelKey): HTMLElement {
  return document.getElementById(`panel-${key}`) as HTMLElement;
}

function ensureRendered(key: PanelKey): void {
  if (rendered.has(key)) return;
  renderers[key](panelEl(key));
  rendered.add(key);
}

function selectTab(key: PanelKey): void {
  for (const tab of Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'))) {
    const active = tab.dataset.panel === key;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    tab.classList.toggle('active', active);
    panelEl(tab.dataset.panel as PanelKey).hidden = !active;
  }
  ensureRendered(key);
}

/** Old names of the Challenge link; each one opens the Challenge tab. */
const CHALLENGE_HASHES = ['#challenge', '#student-adversary', '#attack-challenge'];
const isSharedLink = (): boolean => location.hash.startsWith('#share=');
const setHash = (hash: string): void => history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);

/** Opening the Challenge by hand puts #challenge in the address, and any other tab takes it out. */
function openTabByHand(key: PanelKey): void {
  if (key === 'challenge') {
    if (location.hash !== '#challenge') setHash('#challenge');
  } else if (isSharedLink() || CHALLENGE_HASHES.includes(location.hash)) {
    setHash('');
  }
  selectTab(key);
}

/**
 * #challenge, the two older names for it, and shared-program links (#share=...) open the Challenge
 * tab, at page load and on every hash change. The older names become #challenge.
 */
function openChallengeFromHash(): boolean {
  if (!isSharedLink() && !CHALLENGE_HASHES.includes(location.hash)) return false;
  if (!isSharedLink() && location.hash !== '#challenge') setHash('#challenge');
  selectTab('challenge');
  requestAnimationFrame(() => panelEl('challenge').scrollIntoView({ block: 'start' }));
  return true;
}

function wireTabs(): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => {
      const key = tab.dataset.panel as PanelKey;
      openTabByHand(key);
      // The panel's top comes to rest just under the sticky top bar (its scroll-margin-top).
      panelEl(key).scrollIntoView({ block: 'start' });
    });
    tab.addEventListener('keydown', (e) => {
      let next = -1;
      if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next >= 0) {
        e.preventDefault();
        tabs[next].focus();
        openTabByHand(tabs[next].dataset.panel as PanelKey);
      }
    });
  });
}

wireTabs();
if (!openChallengeFromHash()) selectTab('byhand');
window.addEventListener('hashchange', openChallengeFromHash);
