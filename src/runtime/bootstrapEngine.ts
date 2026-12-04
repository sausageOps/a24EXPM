import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import barba from '@barba/core';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { installLocalRouteResponder, installUnknownRouteFallback } from '../lib/localRouteResponder';
import { resolveRoute, syncDocumentMetadata } from '../lib/router';
import { startExperienceCore } from './experienceCore.js';
// Registers window.siteJewelCaseExtension (Films-rail decorative jewel case).
// Side-effect import so the extension is available before the core initialises.
import './jewelCase';
import { getRuntimeConfiguration } from './runtimeConfiguration';
import { inspectRuntimeContract } from './runtimeDiagnostics';

declare global {
  interface Window {
    gsap: typeof gsap;
    CustomEase: typeof CustomEase;
    ScrollTrigger: typeof ScrollTrigger;
    SplitText: typeof SplitText;
    Lenis: typeof Lenis;
    barba: typeof barba;
    THREE: typeof THREE;
    RectAreaLightUniformsLib: typeof RectAreaLightUniformsLib;
    threeReady: Promise<{
      THREE: typeof THREE;
      RectAreaLightUniformsLib: typeof RectAreaLightUniformsLib;
    }>;
  }
}

let initialized = false;

/**
 * `:focus-visible` alone also matches programmatic focus on touch browsers,
 * which made the gallery's keyboard indicator appear on page load. Track the
 * last input modality so the indicator is shown for keyboard operation only.
 */
function installKeyboardFocusModality(): void {
  const root = document.documentElement;
  const setKeyboard = (keyboard: boolean) => root.toggleAttribute('data-keyboard-focus', keyboard);
  setKeyboard(false);
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      setKeyboard(true);
    },
    true
  );
  window.addEventListener('pointerdown', () => setKeyboard(false), true);
}

export function bootstrapExperience(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  document.body.setAttribute('color-mode', '');
  document.body.setAttribute('data-barba', 'wrapper');

  installLocalRouteResponder();
  installUnknownRouteFallback();
  installKeyboardFocusModality();

  gsap.registerPlugin(CustomEase, ScrollTrigger, SplitText);

  Object.assign(window, {
    gsap,
    CustomEase,
    ScrollTrigger,
    SplitText,
    Lenis,
    barba,
    THREE,
    RectAreaLightUniformsLib,
  });

  window.threeReady = Promise.resolve({ THREE, RectAreaLightUniformsLib });

  barba.hooks.afterEnter(() => {
    syncDocumentMetadata(resolveRoute(window.location.pathname));
  });

  window.addEventListener('popstate', () => {
    syncDocumentMetadata(resolveRoute(window.location.pathname));
  });

  // React's effect runs after the initial DOM commit. Barba owns later page swaps.
  // Diagnostics only read the DOM; never gate startup or repair runtime-owned nodes.
  if (import.meta.env.DEV) {
    const report = (root: ParentNode) => {
      for (const issue of inspectRuntimeContract(root)) console.warn(`[A24 runtime] ${issue}`);
    };
    report(document);
    barba.hooks.afterEnter(() => report(document));
  }

  // No core-wide destroy/restart API exists. Do not add React effect cleanup here.
  startExperienceCore(getRuntimeConfiguration());
}
