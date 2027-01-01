import { gameState, GameStates } from "./gameStates.js";

const GAME_ID = "block-blast";
const params = new URLSearchParams(window.location.search);

function postToHub(payload) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ gameId: GAME_ID, ...payload }, "*");
    }
  } catch {
    // Ignore cross-origin frame messaging errors
  }
}

// Apply initial Hub mute state & synced best score cleanly
if (params.get("muted") === "1") {
  gameState.isSoundOn = false;
}

const initialBest = Number(params.get("best"));
if (Number.isFinite(initialBest) && initialBest > gameState.bestScore) {
  const roundedBest = Math.floor(initialBest);
  gameState.bestScore = roundedBest;
  gameState.displayBestScore = roundedBest;
  try {
    localStorage.setItem("blockBlastBestScore", String(roundedBest));
  } catch {
    // Ignore storage quota errors
  }
}

window.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "hub:set-muted" && typeof data.muted === "boolean") {
    gameState.isSoundOn = !data.muted;
  } else if (data.type === "hub:sync-best" && typeof data.bestScore === "number") {
    const incomingBest = Math.floor(data.bestScore);
    if (Number.isFinite(incomingBest) && incomingBest > gameState.bestScore) {
      gameState.bestScore = incomingBest;
      gameState.displayBestScore = incomingBest;
      try {
        localStorage.setItem("blockBlastBestScore", String(incomingBest));
      } catch {
        // Ignore storage errors
      }
    }
  }
});

let readySent = false;
let lastScore = -1;
let lastBest = -1;
let lastState = null;

function monitorGameState() {
  if (!readySent && gameState.canvas) {
    readySent = true;
    postToHub({
      type: "hub:game-ready",
      score: gameState.score,
      bestScore: gameState.bestScore,
    });
  }

  const curScore = Number.isFinite(gameState.score) ? Math.floor(gameState.score) : 0;
  const curBest = Number.isFinite(gameState.bestScore) ? Math.floor(gameState.bestScore) : 0;
  const curState = gameState.currentState;

  if (curScore !== lastScore || curBest !== lastBest) {
    lastScore = curScore;
    lastBest = curBest;
    postToHub({
      type: "blockblast:score",
      score: curScore,
      bestScore: curBest,
      streak: gameState.streak || 0,
      state: curState,
    });
  }

  if (curState !== lastState) {
    if (curState === GameStates.GAME_OVER) {
      postToHub({
        type: "blockblast:gameover",
        score: curScore,
        bestScore: curBest,
      });
    } else if (curState === GameStates.START_ANIM && lastState !== null) {
      postToHub({
        type: "blockblast:reset",
        score: 0,
        bestScore: curBest,
      });
    }
    lastState = curState;
  }

  requestAnimationFrame(monitorGameState);
}

requestAnimationFrame(monitorGameState);
