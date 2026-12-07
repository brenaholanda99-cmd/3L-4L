import { useEffect, useLayoutEffect, type RefObject } from 'react';

function prefersReducedMotion(): boolean {
  try {
    return Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

function revealElement(el: HTMLElement, delayMs: number) {
  if (el.getAttribute('data-reveal-state') === 'visible') return;
  if (delayMs > 0) {
    el.style.setProperty('--reveal-delay', `${delayMs}ms`);
  } else {
    el.style.removeProperty('--reveal-delay');
  }
  el.setAttribute('data-reveal-state', 'visible');
}

function resetRevealElement(el: HTMLElement) {
  if (document.activeElement && el.contains(document.activeElement)) return;
  if (el.getAttribute('data-reveal-state') === 'pending') return;
  el.style.removeProperty('--reveal-delay');
  el.setAttribute('data-reveal-state', 'pending');
}

export function useSmoothBlockReveal(
  containerRef: RefObject<HTMLElement | null>,
  triggerKey: string | boolean
) {
  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const reduceMotion = prefersReducedMotion();
    const hasObserver = typeof window !== 'undefined' && 'IntersectionObserver' in window;

    let observer: IntersectionObserver | null = null;
    if (!reduceMotion && hasObserver) {
      observer = new window.IntersectionObserver(
        (entries) => {
          const viewH = window.innerHeight || document.documentElement.clientHeight || 800;
          let visibleBatch = 0;
          entries.forEach((entry) => {
            const target = entry.target as HTMLElement;
            if (entry.isIntersecting) {
              if (target.getAttribute('data-reveal-state') !== 'visible') {
                revealElement(target, Math.min(visibleBatch * 45, 135));
                visibleBatch += 1;
              }
            } else if (entry.boundingClientRect.top >= viewH * 0.96) {
              resetRevealElement(target);
            }
          });
        },
        {
          threshold: 0.06,
          rootMargin: '0px 0px -28px 0px',
        }
      );
    }

    const processBlocks = () => {
      const candidates = root.querySelectorAll<HTMLElement>(
        '[data-reveal]:not([data-reveal-state])'
      );
      if (!candidates.length) return;

      if (reduceMotion || !hasObserver) {
        candidates.forEach((el) => revealElement(el, 0));
        return;
      }

      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const pendingInitial: HTMLElement[] = [];

      candidates.forEach((el) => {
        el.setAttribute('data-reveal-state', 'pending');
        const rect = el.getBoundingClientRect();
        if (rect.top < vh * 0.96) {
          if (rect.bottom > 0) {
            pendingInitial.push(el);
          } else {
            revealElement(el, 0);
          }
        }
        observer?.observe(el);
      });

      if (pendingInitial.length > 0) {
        const raf =
          window.requestAnimationFrame || ((fn: FrameRequestCallback) => window.setTimeout(fn, 16));
        raf(() => {
          raf(() => {
            pendingInitial.forEach((el, idx) => {
              revealElement(el, Math.min(idx * 45, 180));
            });
          });
        });
      }
    };

    processBlocks();

    const mutationObserver = new MutationObserver((mutations) => {
      const hasAddedNodes = mutations.some((m) => m.addedNodes.length > 0);
      if (hasAddedNodes) {
        processBlocks();
      }
    });
    mutationObserver.observe(root, { childList: true, subtree: true });

    return () => {
      mutationObserver.disconnect();
      observer?.disconnect();
    };
  }, [containerRef, triggerKey]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || prefersReducedMotion()) return;

    let lastScrollY = window.scrollY || window.pageYOffset || 0;

    const onScroll = () => {
      const doc = document.documentElement;
      const vh = window.innerHeight || doc.clientHeight || 0;
      if (!vh) return;
      const currentY = window.scrollY || window.pageYOffset || 0;
      const scrollingDown = currentY >= lastScrollY;
      lastScrollY = currentY;
      const nearBottom = currentY + vh >= doc.scrollHeight - 40;

      root.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
        const state = el.getAttribute('data-reveal-state');
        const top = el.getBoundingClientRect().top;
        if (state !== 'visible') {
          if (nearBottom || top < vh * 0.94) {
            revealElement(el, 0);
          }
        } else if (!scrollingDown && !nearBottom && top > vh + 12) {
          resetRevealElement(el);
        }
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [containerRef]);
}
