import { useCallback, useEffect, useState } from 'react';
import {
  loadDeckAnnotations,
  makeAnnotationId,
  saveDeckAnnotations,
  type AnnotationItem,
  type SavedDeckAnnotations,
  type WhiteboardPageDef,
} from '@/src/lib/annotations';

interface PageHistory {
  past: AnnotationItem[][];
  future: AnnotationItem[][];
}

export function useDeckAnnotations(fileId: string, enabled: boolean) {
  const [deck, setDeck] = useState<SavedDeckAnnotations>(() =>
    enabled ? loadDeckAnnotations(fileId) : { pages: {}, whiteboards: [] }
  );
  const [historyByPage, setHistoryByPage] = useState<Record<string, PageHistory>>({});

  useEffect(() => {
    if (!enabled) {
      setDeck({ pages: {}, whiteboards: [] });
      setHistoryByPage({});
      return;
    }
    setDeck(loadDeckAnnotations(fileId));
    setHistoryByPage({});
  }, [fileId, enabled]);

  const updatePageItems = useCallback(
    (pageKey: string, updater: (prev: AnnotationItem[]) => AnnotationItem[]) => {
      if (!enabled) return;
      setDeck((prevDeck) => {
        const currentItems = prevDeck.pages[pageKey] || [];
        const nextItems = updater(currentItems);
        if (nextItems === currentItems) return prevDeck;

        setHistoryByPage((prevHist) => {
          const hist = prevHist[pageKey] || { past: [], future: [] };
          return {
            ...prevHist,
            [pageKey]: {
              past: [...hist.past.slice(-29), currentItems],
              future: [],
            },
          };
        });

        const nextDeck: SavedDeckAnnotations = {
          ...prevDeck,
          pages: {
            ...prevDeck.pages,
            [pageKey]: nextItems,
          },
        };
        saveDeckAnnotations(fileId, nextDeck);
        return nextDeck;
      });
    },
    [enabled, fileId]
  );

  const addAnnotation = useCallback(
    (pageKey: string, item: AnnotationItem) => {
      updatePageItems(pageKey, (prev) => [...prev, item]);
    },
    [updatePageItems]
  );

  const eraseAnnotations = useCallback(
    (pageKey: string, idsToRemove: string[]) => {
      if (idsToRemove.length === 0) return;
      const removeSet = new Set(idsToRemove);
      updatePageItems(pageKey, (prev) => prev.filter((item) => !removeSet.has(item.id)));
    },
    [updatePageItems]
  );

  const clearPage = useCallback(
    (pageKey: string) => {
      updatePageItems(pageKey, (prev) => (prev.length === 0 ? prev : []));
    },
    [updatePageItems]
  );

  const undoPage = useCallback(
    (pageKey: string) => {
      if (!enabled) return;
      const hist = historyByPage[pageKey];
      if (!hist || hist.past.length === 0) return;
      const previous = hist.past[hist.past.length - 1];
      const current = deck.pages[pageKey] || [];

      setHistoryByPage((prevHist) => ({
        ...prevHist,
        [pageKey]: {
          past: hist.past.slice(0, -1),
          future: [current, ...hist.future.slice(0, 29)],
        },
      }));

      setDeck((prevDeck) => {
        const nextDeck: SavedDeckAnnotations = {
          ...prevDeck,
          pages: {
            ...prevDeck.pages,
            [pageKey]: previous,
          },
        };
        saveDeckAnnotations(fileId, nextDeck);
        return nextDeck;
      });
    },
    [enabled, fileId, historyByPage, deck.pages]
  );

  const redoPage = useCallback(
    (pageKey: string) => {
      if (!enabled) return;
      const hist = historyByPage[pageKey];
      if (!hist || hist.future.length === 0) return;
      const next = hist.future[0];
      const current = deck.pages[pageKey] || [];

      setHistoryByPage((prevHist) => ({
        ...prevHist,
        [pageKey]: {
          past: [...hist.past.slice(-29), current],
          future: hist.future.slice(1),
        },
      }));

      setDeck((prevDeck) => {
        const nextDeck: SavedDeckAnnotations = {
          ...prevDeck,
          pages: {
            ...prevDeck.pages,
            [pageKey]: next,
          },
        };
        saveDeckAnnotations(fileId, nextDeck);
        return nextDeck;
      });
    },
    [enabled, fileId, historyByPage, deck.pages]
  );

  const addWhiteboardPage = useCallback(
    (afterSlideIndex: number, aspectRatio = 1.414): WhiteboardPageDef => {
      const wb: WhiteboardPageDef = {
        id: makeAnnotationId(),
        afterSlideIndex,
        title: `Whiteboard ${deck.whiteboards.length + 1}`,
        aspectRatio,
      };
      setDeck((prevDeck) => {
        const nextDeck: SavedDeckAnnotations = {
          ...prevDeck,
          whiteboards: [...prevDeck.whiteboards, wb],
        };
        saveDeckAnnotations(fileId, nextDeck);
        return nextDeck;
      });
      return wb;
    },
    [deck.whiteboards.length, fileId]
  );

  const removeWhiteboardPage = useCallback(
    (wbId: string) => {
      setDeck((prevDeck) => {
        const { [(`wb:${wbId}`)]: _removed, ...restPages } = prevDeck.pages;
        const nextDeck: SavedDeckAnnotations = {
          pages: restPages,
          whiteboards: prevDeck.whiteboards.filter((w) => w.id !== wbId),
        };
        saveDeckAnnotations(fileId, nextDeck);
        return nextDeck;
      });
    },
    [fileId]
  );

  const reloadFromStorage = useCallback(() => {
    if (!enabled) return;
    setDeck(loadDeckAnnotations(fileId));
  }, [enabled, fileId]);

  const canUndo = (pageKey: string) => (historyByPage[pageKey]?.past.length || 0) > 0;
  const canRedo = (pageKey: string) => (historyByPage[pageKey]?.future.length || 0) > 0;

  return {
    deck,
    addAnnotation,
    eraseAnnotations,
    clearPage,
    undoPage,
    redoPage,
    addWhiteboardPage,
    removeWhiteboardPage,
    reloadFromStorage,
    canUndo,
    canRedo,
  };
}
