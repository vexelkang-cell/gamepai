import { MatchFormat, MatchScore, PlayerSide } from './types';

export function createInitialMatchScore(bestOf: MatchFormat = 3): MatchScore {
  return {
    playerPoints: 0,
    aiPoints: 0,
    playerGames: 0,
    aiGames: 0,
    bestOf,
    gamesToWin: bestOf === 5 ? 3 : 2,
    server: 'player',
    gameFirstServer: 'player',
    rallyCount: 0,
    maxRally: 0,
    smashesHit: 0,
    spinsHit: 0,
    lastPointWinner: null,
    lastPointReason: '',
    matchWinner: null,
    isDeuce: false,
    isMatchPoint: false,
    isGamePoint: false,
  };
}

/**
 * Determine who serves based on official ITTF table tennis rules:
 * - Every 2 points before deuce
 * - Every 1 point at deuce (10-10 or higher)
 */
export function computeCurrentServer(
  playerPoints: number,
  aiPoints: number,
  gameFirstServer: PlayerSide
): PlayerSide {
  const totalPoints = playerPoints + aiPoints;
  const other: PlayerSide = gameFirstServer === 'player' ? 'ai' : 'player';

  if (playerPoints >= 10 && aiPoints >= 10) {
    const deuceTurns = totalPoints - 20;
    return deuceTurns % 2 === 0 ? gameFirstServer : other;
  }

  const block = Math.floor(totalPoints / 2);
  return block % 2 === 0 ? gameFirstServer : other;
}

export function isGameWon(points: number, opponentPoints: number): boolean {
  return points >= 11 && points - opponentPoints >= 2;
}

export function checkGamePoint(score: MatchScore): { isGamePoint: boolean; isMatchPoint: boolean } {
  const p = score.playerPoints;
  const a = score.aiPoints;
  const playerClose = p >= 10 && p - a >= 1;
  const aiClose = a >= 10 && a - p >= 1;
  const isGamePoint = playerClose || aiClose;
  const isMatchPoint =
    (playerClose && score.playerGames + 1 >= score.gamesToWin) ||
    (aiClose && score.aiGames + 1 >= score.gamesToWin);
  return { isGamePoint, isMatchPoint };
}

export interface PointAwardResult {
  score: MatchScore;
  gameWonBy: PlayerSide | null;
  matchWonBy: PlayerSide | null;
}

/**
 * Award a single rally point and update game/match/serve rotation state.
 */
export function awardPoint(
  prev: MatchScore,
  winner: PlayerSide,
  reason: string
): PointAwardResult {
  if (prev.matchWinner) {
    return { score: prev, gameWonBy: null, matchWonBy: prev.matchWinner };
  }

  const next: MatchScore = {
    ...prev,
    playerPoints: prev.playerPoints + (winner === 'player' ? 1 : 0),
    aiPoints: prev.aiPoints + (winner === 'ai' ? 1 : 0),
    lastPointWinner: winner,
    lastPointReason: reason,
    rallyCount: 0,
  };

  let gameWonBy: PlayerSide | null = null;
  let matchWonBy: PlayerSide | null = null;

  if (isGameWon(next.playerPoints, next.aiPoints)) {
    gameWonBy = 'player';
    next.playerGames += 1;
  } else if (isGameWon(next.aiPoints, next.playerPoints)) {
    gameWonBy = 'ai';
    next.aiGames += 1;
  }

  if (gameWonBy) {
    if (next.playerGames >= next.gamesToWin) {
      matchWonBy = 'player';
      next.matchWinner = 'player';
    } else if (next.aiGames >= next.gamesToWin) {
      matchWonBy = 'ai';
      next.matchWinner = 'ai';
    } else {
      // Reset points for next game and alternate first server!
      next.playerPoints = 0;
      next.aiPoints = 0;
      next.gameFirstServer = prev.gameFirstServer === 'player' ? 'ai' : 'player';
      next.server = next.gameFirstServer;
    }
  } else {
    next.server = computeCurrentServer(next.playerPoints, next.aiPoints, next.gameFirstServer);
  }

  next.isDeuce = !matchWonBy && next.playerPoints >= 10 && next.aiPoints >= 10;
  const gp = matchWonBy ? { isGamePoint: false, isMatchPoint: false } : checkGamePoint(next);
  next.isGamePoint = gp.isGamePoint;
  next.isMatchPoint = gp.isMatchPoint;

  return { score: next, gameWonBy, matchWonBy };
}
