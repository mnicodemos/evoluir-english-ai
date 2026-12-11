import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { uiPt } from "@/lib/uiDictionary";
import { readStorage, writeStorage } from "./safeStorage";

export type UiLang = "en" | "pt";

export const UI_LANG_KEY = "evoluir-ui-lang";

type Ctx = { lang: UiLang; setLang: (lang: UiLang) => void };

const UiLangContext = createContext<Ctx>({ lang: "pt", setLang: () => {} });

export function useUiLang() {
  return useContext(UiLangContext);
}

const ATTRS = ["placeholder", "aria-label", "title"] as const;

/**
 * True while `current` is still the saved English text or its Portuguese
 * translation, so the saved original still belongs to what is on screen.
 */
export function isTranslationOf(original: string, current: string) {
  if (current === original) return true;
  const key = original.trim();
  const hit = uiPt[key];
  return !!hit && current === original.replace(key, hit);
}

/**
 * Translates only known interface strings (exact match). Lesson content,
 * practice sentences and AI generated text stay as written: they are not in
 * the dictionary, and content containers carry translate="no" so a lesson
 * word that equals an interface label ("Good", "Review") is never changed.
 */
export function UiLangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<UiLang>("pt");
  const rootRef = useRef<HTMLDivElement>(null);
  const originals = useRef(new WeakMap<Node, string>());
  const attrOriginals = useRef(new WeakMap<Element, Record<string, string>>());

  useEffect(() => {
    const stored = readStorage(UI_LANG_KEY);
    if (stored === "pt" || stored === "en") setLangState(stored);
  }, []);

  function setLang(next: UiLang) {
    writeStorage(UI_LANG_KEY, next);
    setLangState(next);
  }

  useEffect(() => {
    document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
  }, [lang]);

  useEffect(() => {
    // The whole page, not only the app container: popovers, dialogs and toasts
    // are portaled to <body>, outside it, and stayed in English.
    const root = rootRef.current ? document.body : null;
    if (!root) return;

    let applying = false;

    function translateText(node: Text) {
      if (node.parentElement?.closest('[translate="no"]')) return;
      let current = node.nodeValue ?? "";
      // React may have rewritten this node since it was translated (a label
      // that went from "Free" to "Premium" once the profile loaded). The saved
      // original then belongs to the old text and must never be put back
      // (test report, 2026-12-11: the Premium badge read Free after PT -> EN).
      const saved = originals.current.get(node);
      if (saved !== undefined && !isTranslationOf(saved, current)) {
        originals.current.delete(node);
      }
      const key = current.trim();
      if (!key) return;
      if (lang === "pt") {
        const hit = uiPt[key];
        if (hit && hit !== key) {
          if (!originals.current.has(node)) originals.current.set(node, current);
          node.nodeValue = current.replace(key, hit);
        }
      } else {
        const original = originals.current.get(node);
        if (original !== undefined && original !== current) {
          node.nodeValue = original;
          current = original;
        }
        originals.current.delete(node);
      }
    }

    function translateAttrs(el: Element) {
      if (el.closest('[translate="no"]')) return;
      for (const attr of ATTRS) {
        const current = el.getAttribute(attr);
        if (!current) continue;
        const key = current.trim();
        const saved = attrOriginals.current.get(el);
        // Same rule as text: an attribute React changed keeps its new value.
        if (saved?.[attr] !== undefined && !isTranslationOf(saved[attr], current)) {
          delete saved[attr];
        }
        if (lang === "pt") {
          const hit = uiPt[key];
          if (hit && hit !== key) {
            const next = attrOriginals.current.get(el) ?? {};
            if (next[attr] === undefined) {
              next[attr] = current;
              attrOriginals.current.set(el, next);
            }
            el.setAttribute(attr, hit);
          }
        } else if (saved?.[attr] !== undefined) {
          if (saved[attr] !== current) el.setAttribute(attr, saved[attr]);
          delete saved[attr];
        }
      }
    }

    function walk(node: Node) {
      if (node.nodeType === Node.TEXT_NODE) {
        translateText(node as Text);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      if (el.tagName === "SCRIPT" || el.tagName === "STYLE") return;
      if (el.getAttribute("translate") === "no") return;
      translateAttrs(el);
      el.childNodes.forEach(walk);
    }

    function run(targets: Node[]) {
      if (applying) return;
      applying = true;
      try {
        targets.forEach(walk);
      } finally {
        applying = false;
      }
    }

    const observer = new MutationObserver((records) => {
      if (applying) return;
      const targets: Node[] = [];
      for (const record of records) {
        if (record.type === "characterData") targets.push(record.target);
        else if (record.type === "attributes") targets.push(record.target);
        else record.addedNodes.forEach((n) => targets.push(n));
      }
      if (targets.length) run(targets);
    });

    // Lazy routes may still be hydrating when this provider's effect runs.
    // Defer DOM translation until React has finished attaching to the route.
    const timer = window.setTimeout(() => {
      run([root]);
      observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: [...ATTRS],
      });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [lang]);

  return (
    <UiLangContext.Provider value={{ lang, setLang }}>
      <div ref={rootRef}>{children}</div>
    </UiLangContext.Provider>
  );
}

export function UiLangToggle({ className }: { className?: string }) {
  const { lang, setLang } = useUiLang();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === "en" ? "pt" : "en")}
      aria-label={lang === "en" ? "Mudar idioma para português" : "Switch language to English"}
      className={
        "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:min-h-10 lg:min-w-10 " +
        (className ?? "")
      }
    >
      {lang === "en" ? "EN" : "PT"}
    </button>
  );
}
