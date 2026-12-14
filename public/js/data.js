import { state, elements } from "./state.js";
import {
  decodeHtmlEntities,
  toNumber,
  normalizeTournamentLevel,
  parseOvertime,
  normalizeStageType,
  normalizeStageName,
} from "./utils.js";
import {
  normalizePlayerRecord,
  normalizeAliasIds,
  getEffectiveAliasGroup,
  getAliasGroup,
  getPlayerById,
} from "./players.js";

function setBoundedCache(cache, key, value, maxEntries = 12) {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > maxEntries) {
    cache.delete(cache.keys().next().value);
  }
}

export async function fetchJson(url, timeoutMs = 20000, externalSignal = null) {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromCaller = () => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) abortFromCaller();
  else externalSignal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (res.status === 404) return null;
    if (!res.ok) {
      const error = new Error(`Failed to fetch ${url} (${res.status})`);
      error.status = res.status;
      throw error;
    }
    return await res.json();
  } catch (err) {
    if (err?.name === "AbortError") {
      if (timedOut) throw new Error(`Timed out loading ${url}`);
      throw err;
    }
    throw err;
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", abortFromCaller);
  }
}

export async function loadPlayerIndex() {
  // Both files are needed; fetch them side by side rather than one after the other.
  const aliasesRequest = fetchJson("aliases.json");
  aliasesRequest.catch(() => {});
  const payload = await fetchJson("data/players.json");
  if (!Array.isArray(payload)) {
    throw new Error("Player index is missing or invalid.");
  }
  state.playersById.clear();
  state.aliasMap.clear();
  state.players = payload
    .map(normalizePlayerRecord)
    .filter((player) => Number.isInteger(Number(player?.id))
      && Number(player.id) > 0
      && player.name
      && player.name.trim())
    .map((player) => ({ ...player, id: Number(player.id) }));
  state.players.forEach((player) => state.playersById.set(player.id, player));
  const aliasesPayload = (await aliasesRequest)
    || (await fetchJson("data/aliases.json"));
  if (!aliasesPayload) {
    throw new Error("Alias index is missing or unavailable.");
  }
  const groups = Array.isArray(aliasesPayload)
    ? aliasesPayload
    : Array.isArray(aliasesPayload.groups)
      ? aliasesPayload.groups
      : null;
  if (!groups) {
    throw new Error("Alias index is malformed.");
  }
  groups.forEach((group) => {
    const ids = Array.isArray(group)
      ? group
      : group && Array.isArray(group.ids) ? group.ids : [];
    const normalized = normalizeAliasIds(ids).filter((id) => state.playersById.has(id));
    if (normalized.length < 2) return;
    if (normalized.some((id) => state.aliasMap.has(id))) {
      console.warn("Skipping overlapping alias group:", normalized.join(","));
      return;
    }
    normalized.forEach((id) => {
      state.aliasMap.set(id, normalized);
    });
  });
}

export async function fetchPlayerPayload(playerId, signal = null) {
  if (state.playerFileCache.has(playerId)) {
    const cached = state.playerFileCache.get(playerId);
    // Mark it as recently used, so the files of the open view are the last to go.
    setBoundedCache(state.playerFileCache, playerId, cached);
    return cached;
  }
  const existingRequest = state.playerFileRequests.get(playerId);
  if (existingRequest && !existingRequest.signal?.aborted) {
    return existingRequest.promise;
  }
  if (existingRequest) {
    state.playerFileRequests.delete(playerId);
  }
  const request = (async () => {
    const payload = await fetchJson(`data/h2h/${playerId}.json`, 20000, signal);
    if (!payload) return null;
    const normalizedPayload = {
      ...payload,
      player: normalizePlayerRecord(payload.player),
    };
    setBoundedCache(state.playerFileCache, playerId, normalizedPayload);
    return normalizedPayload;
  })();
  const requestEntry = { promise: request, signal };
  state.playerFileRequests.set(playerId, requestEntry);
  try {
    return await request;
  } finally {
    if (state.playerFileRequests.get(playerId) === requestEntry) {
      state.playerFileRequests.delete(playerId);
    }
  }
}

// The views read ratings, forecasts and results against each nation straight from the
// cached player files (charts.js, summary.js, story.js, share.js). The match caches below
// outlive those files, so a cached view loads its files again before it is shown.
async function ensurePlayerFiles(ids, signal) {
  for (const id of ids) {
    await fetchPlayerPayload(id, signal);
  }
}

export function normalizeMatchBase(raw) {
  const date = raw.date || raw.Date || "";
  const ts = Date.parse(date);
  const stage = decodeHtmlEntities(raw.stage || raw.Stage || "");
  const tournamentName = decodeHtmlEntities(raw.tournament_name || raw.TournamentName || "");
  const tournamentId = raw.tournament_id ?? raw.TournamentID ?? null;
  const tournamentLevel = normalizeTournamentLevel(
    raw.tournament_level ?? raw.TournamentLevel ?? raw.Level ?? null
  );
  const stageId = raw.stage_id ?? raw.StageID ?? null;
  const stageSequence = raw.stage_sequence ?? raw.StageSequence ?? null;
  const roundNumber = raw.round_number ?? raw.RoundNumber ?? null;
  const playoffGameNumber = raw.playoff_game_number ?? raw.PlayoffGameNumber ?? null;
  const source = decodeHtmlEntities(raw.source || raw.Source || "");
  const sourceUrl = decodeHtmlEntities(raw.source_url || raw.SourceURL || "");
  const stageUrl = decodeHtmlEntities(raw.stage_url || raw.StageURL || "");
  const resultUrl = decodeHtmlEntities(raw.result_url || raw.ResultURL || "");
  const tournamentUrl = decodeHtmlEntities(raw.tournament_url || raw.TournamentURL || "");
  const sourceTournamentId = raw.source_tournament_id ?? raw.SourceTournamentID ?? "";
  const sourceStageId = raw.source_stage_id ?? raw.SourceStageID ?? "";
  const sourceMatchId = raw.source_match_id ?? raw.SourceMatchID ?? "";

  const stageType = normalizeStageType(raw.stage_type ?? raw.StageType ?? "", stage, tournamentName);
  const displayStage = normalizeStageName(stage, stageType);

  return {
    date,
    ts: Number.isFinite(ts) ? ts : 0,
    year: date ? date.slice(0, 4) : "",
    tournament_name: tournamentName,
    tournament_id: tournamentId !== null ? Number(tournamentId) : null,
    tournament_key: tournamentId != null ? `id:${tournamentId}` : `name:${tournamentName || "unknown"}`,
    tournament_level: tournamentLevel,
    stage: displayStage,
    stage_type: stageType,
    stage_id: stageId != null ? Number(stageId) : null,
    stage_sequence: stageSequence != null ? Number(stageSequence) : null,
    round_number: roundNumber != null ? Number(roundNumber) : null,
    playoff_game_number: playoffGameNumber != null ? Number(playoffGameNumber) : null,
    source,
    source_url: sourceUrl,
    stage_url: stageUrl,
    result_url: resultUrl,
    tournament_url: tournamentUrl,
    source_tournament_id: sourceTournamentId != null ? String(sourceTournamentId) : "",
    source_stage_id: sourceStageId != null ? String(sourceStageId) : "",
    source_match_id: sourceMatchId != null ? String(sourceMatchId) : "",
  };
}

export function finishMatchNormalization(raw, goalsA, goalsB) {
  const base = normalizeMatchBase(raw);
  const overtime = parseOvertime(raw.overtime ?? raw.Overtime ?? raw.overtime_raw);
  const diff = goalsA - goalsB;

  return {
    ...base,
    goals_a: goalsA,
    goals_b: goalsB,
    goal_diff: diff,
    goal_abs: Math.abs(diff),
    overtime,
    result: diff > 0 ? "A" : diff < 0 ? "B" : "D",
  };
}

export function normalizePlayerMatch(raw, isPlayerA) {
  const goalsFor = toNumber(raw.goals_for_player ?? raw.goals_player ?? raw.goals_id1 ?? 0);
  const goalsOpp = toNumber(raw.goals_for_opponent ?? raw.goals_opponent ?? raw.goals_id2 ?? 0);
  return finishMatchNormalization(raw, isPlayerA ? goalsFor : goalsOpp, isPlayerA ? goalsOpp : goalsFor);
}

export function normalizeSinglePlayerMatch(raw, opponentId, opponentPlayer) {
  const normalized = normalizePlayerMatch(raw, true);
  const fallbackName = opponentId ? `Player ${opponentId}` : "Unknown opponent";
  return {
    ...normalized,
    opponent_id: opponentId ?? null,
    opponent_name: decodeHtmlEntities(opponentPlayer?.name || getPlayerById(opponentId)?.name || fallbackName),
  };
}

export function buildMatchKey(match) {
  const stableSourceId = match.source_match_id
    ? `${match.source || ""}|${match.source_tournament_id || ""}|${match.source_stage_id || ""}|${match.source_match_id}`
    : "";
  if (stableSourceId) return stableSourceId;
  return [
    match.date || "",
    match.tournament_id ?? match.tournament_name ?? "",
    match.stage_id ?? match.stage ?? "",
    match.stage_type || "",
    match.stage_sequence ?? "",
    match.round_number ?? "",
    match.playoff_game_number ?? "",
    match.goals_a ?? "",
    match.goals_b ?? "",
    match.overtime ? 1 : 0,
  ].join("|");
}

export function buildScopedMatchKey(match) {
  return `${match.opponent_id ?? ""}|${buildMatchKey(match)}`;
}

export async function buildGroupMatches(groupA, groupB, onProgress, signal = null) {
  const matches = [];
  const seen = new Set();
  const opponentIds = groupB.map((id) => String(id));

  for (let i = 0; i < groupA.length; i += 1) {
    const playerId = groupA[i];
    if (onProgress) {
      onProgress(i + 1, groupA.length);
    }
    const payload = await fetchPlayerPayload(playerId, signal);
    if (!payload || !payload.opponents) continue;
    for (const opponentId of opponentIds) {
      const opponent = payload.opponents[opponentId];
      if (!opponent || !Array.isArray(opponent.matches)) continue;
      opponent.matches.forEach((match) => {
        const normalized = normalizePlayerMatch(match, true);
        const key = buildMatchKey(normalized);
        if (seen.has(key)) return;
        seen.add(key);
        matches.push(normalized);
      });
    }
  }

  return matches;
}

export async function loadPlayerStats(
  playerId,
  onProgress,
  explicitIds = [],
  signal = null
) {
  const groupA = getEffectiveAliasGroup(playerId, explicitIds);
  const cacheKey = groupA.join(",");
  if (state.playerStatsCache.has(cacheKey)) {
    await ensurePlayerFiles(groupA, signal);
    return state.playerStatsCache.get(cacheKey);
  }

  const selfIds = new Set(groupA.map((id) => Number(id)));
  const matches = [];
  const seen = new Set();
  let playerA = getPlayerById(playerId) || { id: playerId, name: `Player ${playerId}` };

  for (let index = 0; index < groupA.length; index += 1) {
    const groupId = groupA[index];
    if (onProgress) onProgress(index + 1, groupA.length);
    const payload = await fetchPlayerPayload(groupId, signal);
    if (!payload || !payload.opponents) continue;
    if (!playerA?.name && payload.player) playerA = payload.player;

    Object.entries(payload.opponents).forEach(([opponentIdRaw, opponentPayload]) => {
      const opponentId = Number(opponentIdRaw);
      if (!Number.isFinite(opponentId) || selfIds.has(opponentId)) return;
      if (!opponentPayload || !Array.isArray(opponentPayload.matches)) return;
      const opponentPlayer = opponentPayload.player || getPlayerById(opponentId);

      opponentPayload.matches.forEach((match) => {
        const normalized = normalizeSinglePlayerMatch(match, opponentId, opponentPlayer);
        const key = buildScopedMatchKey(normalized);
        if (seen.has(key)) return;
        seen.add(key);
        matches.push(normalized);
      });
    });
  }

  const data = {
    playerA,
    playerB: { id: null, name: "Opponents" },
    matches,
  };
  setBoundedCache(state.playerStatsCache, cacheKey, data, 6);
  return data;
}

export async function loadMatchup(
  p1,
  p2,
  onProgress,
  explicitIdsA = [],
  explicitIdsB = [],
  signal = null
) {
  const groupA = getEffectiveAliasGroup(p1, explicitIdsA);
  const groupB = getEffectiveAliasGroup(p2, explicitIdsB);
  const cacheKey = `${groupA.join(",")}-${groupB.join(",")}`;
  if (state.pairCache.has(cacheKey)) {
    const cached = state.pairCache.get(cacheKey);
    await ensurePlayerFiles(cached.fileIds || groupA, signal);
    return cached;
  }

  if (groupA.length > 1 || groupB.length > 1) {
    const matches = await buildGroupMatches(groupA, groupB, onProgress, signal);
    const playerA = getPlayerById(p1) || { id: p1, name: `Player ${p1}` };
    const playerB = getPlayerById(p2) || { id: p2, name: `Player ${p2}` };
    const data = { playerA, playerB, matches, fileIds: groupA };
    setBoundedCache(state.pairCache, cacheKey, data, 20);
    return data;
  }

  // The build emits player-centric files, so start with p1 instead of making
  // a guaranteed 404 request for a legacy pair-centric path.
  const playerPayload = await fetchPlayerPayload(p1, signal);
  if (playerPayload && playerPayload.opponents) {
    const opponent = playerPayload.opponents[String(p2)];
    if (opponent) {
      const playerA = playerPayload.player || getPlayerById(p1) || { id: p1, name: `Player ${p1}` };
      const playerB = opponent.player || getPlayerById(p2) || { id: p2, name: `Player ${p2}` };
      const matches = Array.isArray(opponent.matches)
        ? opponent.matches.map((match) => normalizePlayerMatch(match, true))
        : [];
      const data = { playerA, playerB, matches, fileIds: [p1] };
      setBoundedCache(state.pairCache, cacheKey, data, 20);
      return data;
    }
  }

  const otherPayload = await fetchPlayerPayload(p2, signal);
  if (otherPayload && otherPayload.opponents) {
    const opponent = otherPayload.opponents[String(p1)];
    if (opponent) {
      const playerA = getPlayerById(p1) || { id: p1, name: `Player ${p1}` };
      const playerB = otherPayload.player || getPlayerById(p2) || { id: p2, name: `Player ${p2}` };
      const matches = Array.isArray(opponent.matches)
        ? opponent.matches.map((match) => normalizePlayerMatch(match, false))
        : [];
      const data = { playerA, playerB, matches, fileIds: [p1, p2] };
      setBoundedCache(state.pairCache, cacheKey, data, 20);
      return data;
    }
  }

  return null;
}

// Everyone a player (or alias group) has met, keyed by canonical opponent ID, with game counts.
export async function fetchOpponentCounts(playerId, explicitIds = [], signal = null) {
  const groupIds = getEffectiveAliasGroup(playerId, explicitIds);
  const opponentMap = new Map();

  for (const gId of groupIds) {
    const payload = await fetchPlayerPayload(gId, signal);
    if (!payload || !payload.opponents) continue;
    for (const [oppIdStr, oppData] of Object.entries(payload.opponents)) {
      const oppId = Number(oppIdStr);
      if (!Number.isFinite(oppId)) continue;
      const totalMatches = oppData.summary?.total_matches || (Array.isArray(oppData.matches) ? oppData.matches.length : 0);
      const existing = opponentMap.get(oppId);
      if (existing) {
        existing.totalMatches += totalMatches;
      } else {
        opponentMap.set(oppId, { totalMatches });
      }
    }
  }

  // Expand alias groups for opponents too
  const expandedMap = new Map();
  for (const [oppId, data] of opponentMap) {
    const aliasGroup = getAliasGroup(oppId);
    const primaryId = aliasGroup[0];
    const existing = expandedMap.get(primaryId);
    if (existing) {
      existing.totalMatches += data.totalMatches;
    } else {
      expandedMap.set(primaryId, { ...data });
    }
  }

  // Remove self from opponents
  const selfGroup = getEffectiveAliasGroup(playerId, explicitIds);
  for (const selfId of selfGroup) {
    expandedMap.delete(selfId);
  }
  return expandedMap;
}

// The opponent box (player B) is always in one of these states, set only here:
//   none     no first player yet: disabled, "Pick a player first"
//   loading  the first player's opponents are loading: disabled and busy
//   ready    opponents loaded: enabled, "Anyone"
//   failed   the opponents could not be loaded: disabled, "Could not load opponents"
const OPPONENT_BOX = {
  none: { disabled: true, placeholder: "Pick a player first" },
  loading: { disabled: true, placeholder: "Loading opponents..." },
  ready: { disabled: false, placeholder: "Anyone" },
  failed: { disabled: true, placeholder: "Could not load opponents" },
};
let opponentBoxStatus = "none";

export function getOpponentBoxStatus() {
  return opponentBoxStatus;
}

export function setOpponentBox(status, opponents = null) {
  const config = OPPONENT_BOX[status];
  opponentBoxStatus = status;
  const feedback = document.getElementById("search-feedback");
  if (feedback) feedback.textContent = status === "failed" || status === "loading"
    ? config.placeholder : "";
  state.opponentsLoading = status === "loading";
  if (status === "ready") state.opponentsOfA = opponents || state.opponentsOfA;
  else if (status !== "loading") state.opponentsOfA = new Map();
  if (elements.playerBLoader) elements.playerBLoader.hidden = status !== "loading";
  if (!elements.playerB) return;
  elements.playerB.disabled = config.disabled;
  elements.playerB.placeholder = config.placeholder;
  if (status === "loading") elements.playerB.setAttribute("aria-busy", "true");
  else elements.playerB.removeAttribute("aria-busy");
}

let opponentsRequestToken = 0;

// Abandons the opponent list that is loading, if any. The caller sets what comes next.
export function cancelOpponentLoading() {
  opponentsRequestToken += 1;
  if (opponentBoxStatus === "loading") setOpponentBox("none");
}

export async function loadOpponentsForPlayer(playerId, explicitIds = [], signal = null) {
  opponentsRequestToken += 1;
  const currentToken = opponentsRequestToken;
  setOpponentBox("loading");

  try {
    const expandedMap = await fetchOpponentCounts(playerId, explicitIds, signal);
    if (currentToken !== opponentsRequestToken) return false;
    setOpponentBox("ready", expandedMap);
    return true;
  } catch (err) {
    if (currentToken !== opponentsRequestToken) return false;
    // The list shared the view's request, and that request was cancelled (say, by clearing the
    // opponent while the page loaded). The same first player still needs opponents, so load
    // them again on their own rather than treating the cancel as a failure.
    if (err?.name === "AbortError" || signal?.aborted) {
      return loadOpponentsForPlayer(playerId, explicitIds, null);
    }
    console.error("Failed to load opponents:", err);
    setOpponentBox("failed");
    return false;
  }
}
