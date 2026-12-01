export type GameScreen = 'WELCOME' | 'ARENA' | 'SUMMARY';

export type BattleDuration = 3 | 5 | 8;

export type RoundPhase = 'IDLE' | 'COUNTDOWN' | 'BATTLING' | 'RESULT' | 'TIE';

export type Side = 'left' | 'right';

export interface FaceBox {
  x: number; // normalized 0..1 in mirrored screen space
  y: number; // normalized 0..1
  width: number;
  height: number;
}

export interface HeadPose {
  foreheadX: number; // normalized 0..1 in mirrored screen space
  foreheadY: number; // normalized 0..1
  headWidth: number; // normalized 0..1
  headHeight: number; // normalized 0..1
  roll: number; // radians in mirrored screen space
}

export interface DetectedPlayerFace {
  side: Side;
  box: FaceBox;
  headPose: HeadPose;
  smileScore: number; // 0..100
}

export interface CrownWinner {
  id: string;
  name: string;
  score: number;
  peak: number;
  average: number;
  roundNumber: number;
  defeatedName: string;
  timestamp: number;
}

export interface RoundOutcome {
  roundNumber: number;
  leftName: string;
  rightName: string;
  leftPeak: number;
  leftAverage: number;
  leftFinal: number;
  rightPeak: number;
  rightAverage: number;
  rightFinal: number;
  isTie: boolean;
  winnerSide: Side | null;
  winnerName: string | null;
  loserSide: Side | null;
  loserName: string | null;
}
