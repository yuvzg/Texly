'use client';

import { useState, useEffect, useRef } from 'react';
import type { OutlineItem, OutlineParser } from './types';
import { defaultOutlineParser } from './outline-parser';

export interface UseDocumentOutlineOptions {
  debounceMs?: number | undefined;
  parser?: OutlineParser | undefined;
}

/**
 * React hook that extracts LaTeX outline items with debouncing.
 * Prevents main-thread blocking during rapid typing on large documents.
 */
export function useDocumentOutline(
  content: string,
  options: UseDocumentOutlineOptions = {},
): OutlineItem[] {
  const { debounceMs = 200, parser = defaultOutlineParser } = options;
  const [items, setItems] = useState<OutlineItem[]>(() => parser.parse(content));
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const lastParsedLengthRef = useRef<number>(content.length);

  useEffect(() => {
    // If empty or small diff, still debounce to preserve high frame rates
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    if (debounceMs <= 0) {
      setItems(parser.parse(content));
      return;
    }

    timerRef.current = setTimeout(() => {
      const parsed = parser.parse(content);
      setItems(parsed);
      lastParsedLengthRef.current = content.length;
    }, debounceMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [content, debounceMs, parser]);

  return items;
}
