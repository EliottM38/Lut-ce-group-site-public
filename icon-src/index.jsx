import React from 'react';
import { createRoot } from 'react-dom/client';
import { Bus, Handshake, Wrench } from 'lucide-react';
import { Search } from './icons/search';
import { Sun } from './icons/sun';
import { Moon } from './icons/moon';
import { Layers } from './icons/layers';
import { ChartLine } from './icons/chart-line';
import { Wallet } from './icons/wallet';
import { FileText } from './icons/file-text';

const icons = {
  'fa-bus': Bus, 'fa-handshake': Handshake, 'fa-screwdriver-wrench': Wrench,
  'fa-layer-group': Layers, 'fa-file-signature': FileText,
  'fa-chart-line': ChartLine, 'fa-hand-holding-dollar': Wallet,
  'fa-magnifying-glass': Search, 'fa-moon': Moon, 'fa-sun': Sun,
};
const animated = new Set([Search, Sun, Moon, Layers, ChartLine, Wallet, FileText]);
function installIcons() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const targets = document.querySelectorAll('.home-path-grid i, .poles i, .svc i, #btn-search i, #btn-theme i, #sform > i');
  targets.forEach((element) => {
    const iconClass = [...element.classList].find(name => icons[name]);
    if (!iconClass || element.dataset.lucideReady) return;
    const Icon = icons[iconClass];
    element.dataset.lucideReady = 'true';
    element.classList.remove('fa-solid', iconClass);
    element.setAttribute('aria-hidden', 'true');
    createRoot(element).render(<Icon size="1em" {...(!reduceMotion && animated.has(Icon) ? { animateOnHover: true, animateOnTap: true } : {})} />);
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installIcons, { once: true });
else installIcons();
