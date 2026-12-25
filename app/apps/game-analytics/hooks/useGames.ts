'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Game } from '../lib/types';
import { createGameRepository } from '../lib/storage';

export function useGames(userId: string | null) {
  const gameRepository = useMemo(() => createGameRepository(userId), [userId]);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await gameRepository.getAll();
      setGames(data);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, [gameRepository]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const addGame = async (gameData: Omit<Game, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
    try {
      const newGame = await gameRepository.create(gameData);
      setError(null);
      setGames(prev => [...prev, newGame]);
      return newGame;
    } catch (e) {
      setError(e as Error);
      throw e;
    }
  };

  const updateGame = async (id: string, updates: Partial<Game>) => {
    try {
      const updated = await gameRepository.update(id, updates);
      setError(null);
      // Optimistic local update — avoids refresh() which sets loading=true
      // and unmounts the entire UI tree (including modals like AwardsHub).
      setGames(prev => prev.map(g => (g.id === id ? updated : g)));
      return updated;
    } catch (e) {
      setError(e as Error);
      throw e;
    }
  };

  const updateManyGames = async (updates: Array<{ id: string; changes: Partial<Game> }>) => {
    if (updates.length === 0) return;
    try {
      await gameRepository.updateMany(updates);
      setError(null);
      // Optimistic local merge — mirrors the persisted result without a refresh()
      // (which would flip loading=true and unmount the UI tree).
      const now = new Date().toISOString();
      const changeMap = new Map(updates.map(u => [u.id, u.changes]));
      setGames(prev => prev.map(g => {
        const changes = changeMap.get(g.id);
        return changes ? { ...g, ...changes, updatedAt: now } : g;
      }));
    } catch (e) {
      setError(e as Error);
      throw e;
    }
  };

  const deleteGame = async (id: string) => {
    try {
      await gameRepository.delete(id);
      setError(null);
      setGames(prev => prev.filter(g => g.id !== id));
    } catch (e) {
      setError(e as Error);
      throw e;
    }
  };

  return {
    games,
    loading,
    error,
    addGame,
    updateGame,
    updateManyGames,
    deleteGame,
    refresh,
  };
}
