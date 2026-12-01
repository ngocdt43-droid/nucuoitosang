/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import { ArenaScreen } from './components/ArenaScreen';
import { SummaryScreen } from './components/SummaryScreen';
import { WelcomeScreen } from './components/WelcomeScreen';
import type { CrownWinner, GameScreen, Side } from './types/game';

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('WELCOME');
  const [leftName, setLeftName] = useState<string>('An');
  const [rightName, setRightName] = useState<string>('Bình');
  const [queue, setQueue] = useState<string[]>(['Chi', 'Dũng']);
  const [winners, setWinners] = useState<CrownWinner[]>([]);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [persistentPlayerName, setPersistentPlayerName] = useState<string>('Bình');

  const handleUpdatePlayers = useCallback(
    (nextLeft: string, nextRight: string, nextQueue: string[]) => {
      setLeftName(nextLeft);
      setRightName(nextRight);
      setQueue(nextQueue);
    },
    []
  );

  const handleRecordWinner = useCallback((winner: CrownWinner) => {
    setWinners((prev) => [...prev, winner]);
    setPersistentPlayerName(winner.defeatedName);
  }, []);

  const handleAdvanceQueue = useCallback(
    (winnerSide: Side) => {
      if (queue.length === 0) return;
      const [nextChallenger, ...rest] = queue;
      if (winnerSide === 'left') {
        setLeftName(nextChallenger);
      } else {
        setRightName(nextChallenger);
      }
      setQueue(rest);
      setRoundNumber((prev) => prev + 1);
    },
    [queue]
  );

  const handleFinishSession = useCallback((finalPersistentName: string) => {
    setPersistentPlayerName(finalPersistentName);
    setScreen('SUMMARY');
  }, []);

  const handlePlayNewSession = useCallback(() => {
    setWinners([]);
    setRoundNumber(1);
    setLeftName('An');
    setRightName('Bình');
    setQueue(['Chi', 'Dũng']);
    setPersistentPlayerName('Bình');
    setScreen('ARENA');
  }, []);

  if (screen === 'WELCOME') {
    return <WelcomeScreen onStart={() => setScreen('ARENA')} />;
  }

  if (screen === 'SUMMARY') {
    return (
      <SummaryScreen
        winners={winners}
        persistentPlayerName={persistentPlayerName}
        totalRounds={winners.length}
        onPlayNewSession={handlePlayNewSession}
        onBackToArena={() => {
          setRoundNumber((prev) => prev + 1);
          setScreen('ARENA');
        }}
      />
    );
  }

  return (
    <ArenaScreen
      leftName={leftName}
      rightName={rightName}
      queue={queue}
      winners={winners}
      roundNumber={roundNumber}
      onUpdatePlayers={handleUpdatePlayers}
      onRecordWinner={handleRecordWinner}
      onAdvanceQueue={handleAdvanceQueue}
      onFinishSession={handleFinishSession}
    />
  );
}
