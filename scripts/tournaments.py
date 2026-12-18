"""Tournament pages: one compact JSON file per tournament, built from every retained game.

Each file holds the tournament's details, round-robin standings per group, playoff brackets
worked out from the series themselves (with every playoff game), and the biggest upsets by
pre-game rating.
Sources number playoff rounds differently (fractions, per-round stages, plain counters), so
brackets are rebuilt from who beat whom rather than from round numbers.
"""

from __future__ import annotations

import html
import json
import math
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ratings  # noqa: E402

ELO_START = 1500.0
ELO_K = 24.0
# A rating needs this many earlier games before an upset involving it is counted.
UPSET_MIN_GAMES = 30
UPSET_MIN_GAP = 100
UPSET_LIMIT = 5

_PLAYOFF_WORDS = (
    "playoff", "knockout", "elimination", "bracket", "final", "semi", "quarter",
    "round of", "1/",
)
_SECONDARY_BRACKET_RE = re.compile(
    r"^\s*([b-h])\s*[-\s]?\s*(?:playoff|slutspel|sluttspill)", re.IGNORECASE
)
# Team events list team matches, not knockout series. A whole word, so "Steampunk" is no team.
_TEAM_RE = re.compile(r"\bteams?\b")
# Playoff rounds named in the stage (ASCII-folded), earliest first. Checked in this order, so
# "semifinal" and "kvartsfinal" are matched before plain "final".
_ROUND_NAME_RANKS = [
    (re.compile(r"1/64|64-del|round of 128"), 1 / 64),
    (re.compile(r"1/32|32-del|round of 64"), 1 / 32),
    (re.compile(r"1/16|16-del|sextondel|round of 32"), 1 / 16),
    (re.compile(r"1/8|8-del|attondel|round of 16|eighth"), 1 / 8),
    (re.compile(r"kvarts|quarter|1/4|ceturtdal"), 1 / 4),
    (re.compile(r"semi|1/2|pusfin"), 1 / 2),
    (re.compile(r"brons|bronze|third|3rd|tredje"), 0.9),
    (re.compile(r"final|finals"), 1.0),
]


def _plain(value: object) -> str:
    text = "" if value is None or (isinstance(value, float) and math.isnan(value)) else str(value)
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    return text.strip().lower()


def classify_stage(stage_type: object, stage: object, tournament_name: object) -> str:
    """'playoff' or 'round-robin', mirroring normalizeStageType in public/js/utils.js."""
    text = _plain(stage_type).replace("_", "-")
    if text == "playoff":
        return "playoff"
    if text in ("round-robin", "round robin", "roundrobin"):
        return "round-robin"
    stage_text = _plain(stage)
    if _TEAM_RE.search(stage_text) or _TEAM_RE.search(_plain(tournament_name)):
        return "round-robin"
    if any(word in stage_text for word in _PLAYOFF_WORDS):
        return "playoff"
    return "round-robin"


def playoff_round_rank(stage: object, round_value: object) -> float:
    """Sort key for when a playoff round was played: a round named in the stage, else the
    source's round number (fractions like 0.125 for a 1/8 final, or a plain counter)."""
    text = _plain(stage)
    for pattern, rank in _ROUND_NAME_RANKS:
        if pattern.search(text):
            return rank
    try:
        value = float(round_value)
    except (TypeError, ValueError):
        return 0.0
    return 0.0 if math.isnan(value) else value


def compute_pre_game_ratings(matches: pd.DataFrame) -> pd.DataFrame:
    """Elo rating and games played for both players before each game, in playing order."""
    order = matches.sort_values(
        ratings.playing_order_columns(matches), kind="mergesort", na_position="last"
    ).index
    p1 = matches.loc[order, "player1_id"].astype("int64").tolist()
    p2 = matches.loc[order, "player2_id"].astype("int64").tolist()
    g1 = matches.loc[order, "goals_player1"].astype("int64").tolist()
    g2 = matches.loc[order, "goals_player2"].astype("int64").tolist()
    count = len(order)
    elo1 = [0.0] * count
    elo2 = [0.0] * count
    games1 = [0] * count
    games2 = [0] * count
    rating: Dict[int, float] = {}
    played: Dict[int, int] = {}
    for i in range(count):
        a, b = p1[i], p2[i]
        ra = rating.get(a, ELO_START)
        rb = rating.get(b, ELO_START)
        elo1[i], elo2[i] = ra, rb
        games1[i], games2[i] = played.get(a, 0), played.get(b, 0)
        expected = 1.0 / (1.0 + 10.0 ** ((rb - ra) / 400.0))
        score = 1.0 if g1[i] > g2[i] else 0.0 if g1[i] < g2[i] else 0.5
        change = ELO_K * (score - expected)
        rating[a] = ra + change
        rating[b] = rb - change
        played[a] = games1[i] + 1
        played[b] = games2[i] + 1
    return pd.DataFrame(
        {"elo1": elo1, "elo2": elo2, "games1": games1, "games2": games2}, index=order
    )


class _UnionFind:
    def __init__(self) -> None:
        self.parent: Dict[int, int] = {}

    def find(self, item: int) -> int:
        self.parent.setdefault(item, item)
        while self.parent[item] != item:
            self.parent[item] = self.parent[self.parent[item]]
            item = self.parent[item]
        return item

    def union(self, a: int, b: int) -> None:
        self.parent[self.find(a)] = self.find(b)


def _components(pairs: Iterable[Tuple[int, int]]) -> List[set]:
    uf = _UnionFind()
    for a, b in pairs:
        uf.union(a, b)
    groups: Dict[int, set] = {}
    for item in list(uf.parent):
        groups.setdefault(uf.find(item), set()).add(item)
    return list(groups.values())


def build_standings(games: List[dict]) -> List[dict]:
    """Round-robin groups (players linked by games), each with a standings table.

    Two points for a win, one for a draw; ties broken by goal difference, then goals scored.
    """
    groups = _components((g["p1"], g["p2"]) for g in games)
    result = []
    for members in groups:
        rows = {pid: {"id": pid, "p": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0}
                for pid in members}
        for g in games:
            if g["p1"] not in members:
                continue
            for pid, gf, ga in ((g["p1"], g["g1"], g["g2"]), (g["p2"], g["g2"], g["g1"])):
                row = rows[pid]
                row["p"] += 1
                row["gf"] += gf
                row["ga"] += ga
                row["w" if gf > ga else "l" if gf < ga else "d"] += 1
        table = []
        for row in rows.values():
            row["pts"] = row["w"] * 2 + row["d"]
            table.append(row)
        table.sort(key=lambda r: (-r["pts"], -(r["gf"] - r["ga"]), -r["gf"], r["id"]))
        result.append(table)
    result.sort(key=lambda t: (-len(t), t[0]["id"] if t else 0))
    return result


def _round_name(depth: int) -> str:
    if depth == 0:
        return "Final"
    if depth == 1:
        return "Semifinals"
    if depth == 2:
        return "Quarterfinals"
    return f"Round of {2 ** (depth + 1)}"


def _bracket(items: List[dict], stage_names: Dict[object, str]) -> dict:
    """One bracket from linked series, in playing order.

    A series is on the main path when neither player has lost a series yet; the champion is
    the one main-path player who never loses. Rounds count back from the final (0): a series
    is one round before the next main-path series its winner played. Other series (third
    place, placement) are listed separately.
    """
    lost: set = set()
    for s in items:
        s["main"] = s["a"] not in lost and s["b"] not in lost
        if s["winner"] is not None:
            lost.add(s["b"] if s["winner"] == s["a"] else s["a"])
    main = [s for s in items if s["main"] and s["winner"] is not None]
    unbeaten = {s["winner"] for s in main} - lost
    champion = next(iter(unbeaten)) if len(unbeaten) == 1 else None
    runner_up = None
    if champion is not None:
        final = [s for s in main if champion in (s["a"], s["b"])][-1]
        runner_up = final["b"] if final["a"] == champion else final["a"]
    # Walk back from the end: a series is one round before the next one its winner played.
    next_depth: Dict[int, int] = {}
    for s in reversed(main):
        following = next_depth.get(s["winner"])
        s["depth"] = 0 if following is None else following + 1
        next_depth[s["a"]] = s["depth"]
        next_depth[s["b"]] = s["depth"]
    rounds: Dict[int, list] = {}
    other = []
    for s in items:
        if not s["main"] or s["winner"] is None:
            other.append(s)
            continue
        rounds.setdefault(s["depth"], []).append(s)
    names = {stage_names.get(s["stage"], "") for s in items}
    prefix = next((m.group(1).upper() for m in map(_SECONDARY_BRACKET_RE.match, names) if m),
                  None)
    return {
        "label": f"{prefix}-Playoff" if prefix else "Playoff",
        "secondary": prefix is not None,
        "champion": champion,
        "runner_up": runner_up,
        "rounds": [
            {"name": _round_name(depth), "series": [_series_out(s) for s in rounds[depth]]}
            for depth in sorted(rounds, reverse=True)
        ],
        "other": [_series_out(s) for s in other],
        "_rounds": len(rounds),
        "_size": len(items),
        "_first": min(s["order"] for s in items),
        "_stages": {s["stage"] for s in items},
    }


def _linked_brackets(series: List[dict], stage_names: Dict[object, str]) -> List[dict]:
    """A bracket for each set of players linked by series."""
    out = []
    for members in _components((s["a"], s["b"]) for s in series):
        items = sorted((s for s in series if s["a"] in members), key=lambda s: s["order"])
        out.append(_bracket(items, stage_names))
    return out


def build_brackets(
    series: List[dict],
    stage_names: Dict[object, str],
    stage_seqs: Optional[Dict[object, Optional[int]]] = None,
    first_round_robin_seq: Optional[int] = None,
) -> List[dict]:
    """Group playoff series into brackets and name their rounds.

    Some sources store each round as its own stage (Playoff 1/8, Playoff 1/4, ...); those are
    linked into brackets by the players they share. A stage is kept apart when it is a whole
    knockout on its own (one bracket with a champion over two or more rounds) and some of
    its players had already lost a series in an earlier stage, so they cannot be continuing
    that knockout. That keeps a side cup or a placement playoff from merging with the main
    playoff.

    The main bracket is the largest non-secondary one with a champion; side cups that end
    before the round robin starts come after the rest.
    """
    stage_seqs = stage_seqs or {}
    by_stage: Dict[object, List[dict]] = {}
    for s in series:
        by_stage.setdefault(s["stage"], []).append(s)
    brackets: List[dict] = []
    linked: List[dict] = []
    if len(by_stage) > 1:
        stages = sorted(by_stage.values(), key=lambda items: min(s["order"] for s in items))
        lost_before: set = set()
        for items in stages:
            players = {p for s in items for p in (s["a"], s["b"])}
            alone = _linked_brackets(items, stage_names) if players & lost_before else []
            if (len(alone) == 1 and alone[0]["champion"] is not None
                    and alone[0]["_rounds"] >= 2):
                brackets.extend(alone)
            else:
                linked.extend(items)
            for s in items:
                if s["winner"] is not None:
                    lost_before.add(s["b"] if s["winner"] == s["a"] else s["a"])
    else:
        linked = list(series)
    brackets.extend(_linked_brackets(linked, stage_names))

    def side_cup(bracket: dict) -> bool:
        if first_round_robin_seq is None:
            return False
        seqs = [stage_seqs.get(key) for key in bracket["_stages"]]
        seqs = [seq for seq in seqs if seq is not None]
        return bool(seqs) and max(seqs) <= first_round_robin_seq

    brackets.sort(key=lambda b: (b["secondary"], side_cup(b), b["champion"] is None,
                                 -b["_size"], b["_first"]))
    for bracket in brackets:
        for key in ("_size", "_first", "_rounds", "_stages"):
            del bracket[key]
    if len(brackets) > 1 and not any(b["secondary"] for b in brackets[1:]):
        for index, bracket in enumerate(brackets[1:], start=2):
            bracket["label"] = f"Playoff {index}"
    return brackets


_PLAIN_PLAYOFF_RE = re.compile(r"^Playoff(?: \d+)?$")


def _bracket_players(bracket: dict) -> set:
    return {p for rnd in bracket["rounds"] for s in rnd["series"] for p in s[:2]}


def _relabel_playoffs(brackets: List[dict]) -> None:
    """Number plain "Playoff" brackets in their current order (Playoff, Playoff 2, ...)."""
    plain = [b for b in brackets if not b["secondary"]]
    if len(plain) > 1 and all(_PLAIN_PLAYOFF_RE.match(b["label"]) for b in plain):
        for index, bracket in enumerate(plain, start=1):
            bracket["label"] = "Playoff" if index == 1 else f"Playoff {index}"


def move_to_front(brackets: List[dict], bracket: dict) -> None:
    """Make `bracket` the main one (first) and renumber the plain playoffs."""
    brackets.remove(bracket)
    brackets.insert(0, bracket)
    _relabel_playoffs(brackets)


def promote_main_bracket(brackets: List[dict], round_robin: List[dict]) -> None:
    """Put the playoff of the round robin's best players first.

    Leagues often split the field into an A and a B playoff (or more) of the same size,
    which the sources label alike, so size alone can't tell which one decides the
    tournament. The main playoff is the one with the player who scored the most points per
    game over all round-robin stages (goal difference per game breaks ties). Checked
    against the ITHF ranking, this picks the right playoff in 95% of tournaments with
    several, against 82% for the largest-first rule.
    """
    contenders = [b for b in brackets if not b["secondary"] and b["champion"] is not None]
    if len(contenders) < 2 or not round_robin:
        return
    totals: Dict[int, list] = {}
    for stage in round_robin:
        for group in stage["groups"]:
            for row in group:
                total = totals.setdefault(row["id"], [0, 0, 0])
                total[0] += row["pts"]
                total[1] += row["gf"] - row["ga"]
                total[2] += row["p"]
    if not totals:
        return
    order = sorted(totals, key=lambda p: (-totals[p][0] / max(1, totals[p][2]),
                                          -totals[p][1] / max(1, totals[p][2])))
    rank = {pid: index for index, pid in enumerate(order)}

    def best_seed(bracket: dict) -> int:
        return min((rank[p] for p in _bracket_players(bracket) if p in rank),
                   default=len(rank))

    best = min(contenders, key=best_seed)  # min keeps the current order on ties
    if best is not contenders[0]:
        move_to_front(brackets, best)


def _series_out(s: dict) -> list:
    """[player a, player b, wins a, wins b, [[goals a, goals b, overtime], ...]]."""
    return [s["a"], s["b"], s["wins_a"], s["wins_b"],
            [[g1, g2, 1 if ot else 0] for g1, g2, ot in s["games"]]]


def _series_from_games(games: List[dict]) -> List[dict]:
    by_key: Dict[tuple, dict] = {}
    for g in games:
        a, b = sorted((g["p1"], g["p2"]))
        key = (g["stage"], a, b)
        if key not in by_key:
            by_key[key] = {"stage": g["stage"], "a": a, "b": b, "order": g["order"],
                           "wins_a": 0, "wins_b": 0, "games": []}
        s = by_key[key]
        ga, gb = (g["g1"], g["g2"]) if g["p1"] == a else (g["g2"], g["g1"])
        s["games"].append((ga, gb, g["ot"]))
        if ga > gb:
            s["wins_a"] += 1
        elif gb > ga:
            s["wins_b"] += 1
    for s in by_key.values():
        s["winner"] = (s["a"] if s["wins_a"] > s["wins_b"]
                       else s["b"] if s["wins_b"] > s["wins_a"] else None)
    return list(by_key.values())


def _natural(text: str) -> list:
    return [(0, int(part), "") if part.isdigit() else (1, 0, part.lower())
            for part in re.split(r"(\d+)", text or "") if part]


def _clean(value: object) -> str:
    if value is None or (isinstance(value, float) and math.isnan(value)) or value is pd.NA:
        return ""
    return html.unescape(str(value)).strip()


def _clean_name(value: object) -> str:
    """_clean, with runs of spaces and tabs inside the name collapsed to one space."""
    return re.sub(r"\s+", " ", _clean(value))


# A metadata end date this many days after the last game is a later edit, not the event.
END_DATE_MAX_DAYS_AFTER_GAMES = 7


def _end_date(start: str, metadata_end: str, game_dates: List[str]) -> str:
    """The metadata end date, unless it is before the start or long after the last game."""
    last_game = game_dates[-1] if game_dates else ""
    if not metadata_end:
        return last_game
    if start and metadata_end < start:
        return last_game or start
    if last_game:
        try:
            gap = (pd.Timestamp(metadata_end) - pd.Timestamp(last_game)).days
        except (ValueError, TypeError):
            return last_game
        if gap > END_DATE_MAX_DAYS_AFTER_GAMES:
            return max(last_game, start) if start else last_game
    return metadata_end


def _opt_int(value: object) -> Optional[int]:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(number) else int(number)


_ROW_COLUMNS = [
    "tournament_id", "tournament_name", "tournament_level", "tournament_url", "source", "date",
    "stage", "stage_id", "stage_sequence", "kind_", "player1_id", "player2_id",
    "goals_player1", "goals_player2", "overtime", "elo1", "elo2", "games1", "games2",
    "team_match_id", "team1_id", "team2_id", "team1_name", "team2_name",
]
_TEAM_COLUMNS = ("team_match_id", "team1_id", "team2_id", "team1_name", "team2_name")


def prepare_rows(frame: pd.DataFrame) -> pd.DataFrame:
    """Games with a stage kind and playing order, sorted by tournament then playing order."""
    frame = frame.copy()
    if "round_value" not in frame:
        frame["round_value"] = pd.to_numeric(frame["round_number"], errors="coerce")
    for column, default in (("elo1", np.nan), ("elo2", np.nan), ("games1", 0), ("games2", 0),
                            *((column, None) for column in _TEAM_COLUMNS)):
        if column not in frame:
            frame[column] = default
    kinds: Dict[tuple, str] = {}
    ranks: Dict[tuple, float] = {}
    kind_values = []
    rank_values = []
    # .tolist() first: iterating pandas extension arrays element by element is very slow.
    for stage_type, stage, name, round_value in zip(
        frame["stage_type"].tolist(), frame["stage"].tolist(),
        frame["tournament_name"].tolist(), frame["round_value"].tolist(),
    ):
        key = (stage_type, stage, name)
        kind = kinds.get(key)
        if kind is None:
            kind = kinds[key] = classify_stage(stage_type, stage, name)
        rank = 0.0
        if kind == "playoff":
            rank_key = (stage, round_value)
            rank = ranks.get(rank_key)
            if rank is None:
                rank = ranks[rank_key] = playoff_round_rank(stage, round_value)
        kind_values.append(kind)
        rank_values.append(rank)
    frame["kind_"] = kind_values
    frame["rank_"] = rank_values
    return frame.sort_values(
        ["tournament_id", "stage_sequence", "rank_", "stage_id", "round_value",
         "playoff_game_number", "date"],
        kind="mergesort",
        na_position="last",
    )


def build_tournament_payload(
    tournament_id: int,
    rows: list,
    names: Dict[int, str],
    linked_ids: set,
    details: Optional[dict] = None,
    source_teams: Optional[dict] = None,
) -> dict:
    """The JSON for one tournament page. `rows` are tuples in _ROW_COLUMNS order, in playing
    order, as prepare_rows sorts them. `source_teams` is the event's entry of
    load_source_team_results (Sportscorpion's own team matches and final standings)."""
    details = details or {}
    (_, tournament_name, level, tournament_url, source, *_rest) = rows[0]
    tournament_name = _clean_name(tournament_name)
    stages: Dict[object, dict] = {}
    games: List[dict] = []
    team_rows: list = []
    dates = []
    for order, row in enumerate(rows):
        (_, _, _, _, _, date, stage, stage_id, stage_sequence, kind, p1, p2, g1, g2, ot,
         elo1, elo2, games1, games2, team_match, team1, team2, team1_name, team2_name) = row
        if isinstance(date, str) and date:
            dates.append(date)
        stage_id = _opt_int(stage_id)
        stage_key = (stage_id if stage_id is not None else _clean(stage) or "stage", kind)
        if stage_key not in stages:
            stages[stage_key] = {
                "key": stage_key,
                "name": _clean(stage),
                "type": kind,
                "seq": _opt_int(stage_sequence),
                "games": [],
            }
        game = {
            "stage": stage_key,
            "order": order,
            "p1": int(p1),
            "p2": int(p2),
            "g1": int(g1),
            "g2": int(g2),
            "ot": bool(ot),
            "elo1": None if elo1 is None or elo1 != elo1 else float(elo1),
            "elo2": None if elo2 is None or elo2 != elo2 else float(elo2),
            "games1": int(games1 or 0),
            "games2": int(games2 or 0),
        }
        stages[stage_key]["games"].append(game)
        games.append(game)
        team_match, team1, team2 = _opt_int(team_match), _opt_int(team1), _opt_int(team2)
        if team_match is not None and team1 is not None and team2 is not None:
            team_rows.append((team_match, team1, team2, _clean(team1_name), _clean(team2_name),
                              stage_key, _clean(stage), game))

    # Stages run in sequence order; parallel stages (Group 1, Group 2, ...) by name.
    ordered_stages = sorted(
        stages.values(),
        key=lambda s: (s["seq"] if s["seq"] is not None else 1_000_000, _natural(s["name"]),
                       s["games"][0]["order"]),
    )
    stage_names = {s["key"]: s["name"] for s in ordered_stages}
    round_robin = []
    for stage in ordered_stages:
        if stage["type"] != "round-robin":
            continue
        round_robin.append({
            "name": stage["name"] or "Round-robin",
            "groups": build_standings(stage["games"]),
        })
    playoff_games = [g for s in ordered_stages if s["type"] == "playoff" for g in s["games"]]
    round_robin_seqs = [s["seq"] for s in ordered_stages
                        if s["type"] == "round-robin" and s["seq"] is not None]
    brackets = build_brackets(
        _series_from_games(playoff_games),
        stage_names,
        {s["key"]: s["seq"] for s in ordered_stages},
        min(round_robin_seqs) if round_robin_seqs else None,
    )

    promote_main_bracket(brackets, round_robin)
    champion = runner_up = None
    main_bracket = next((b for b in brackets if not b["secondary"]), None)
    if main_bracket:
        champion, runner_up = main_bracket["champion"], main_bracket["runner_up"]
    elif round_robin and len(round_robin[-1]["groups"]) == 1:
        table = round_robin[-1]["groups"][0]
        champion = table[0]["id"] if table else None
        runner_up = table[1]["id"] if len(table) > 1 else None

    if source_teams and not _is_sportscorpion(source):
        source_teams = None  # Sportscorpion ids only match Sportscorpion pages.
    teams = (build_team_results(team_rows, stage_names, source_teams)
             if team_rows or source_teams else None)
    if teams is not None:
        # In a team event the title goes to a team, never to the player with the most wins.
        champion = runner_up = None

    upsets = []
    for g in games:
        if g["g1"] == g["g2"] or g["elo1"] is None:
            continue
        if min(g["games1"], g["games2"]) < UPSET_MIN_GAMES:
            continue
        p1_won = g["g1"] > g["g2"]
        winner_elo, loser_elo = (g["elo1"], g["elo2"]) if p1_won else (g["elo2"], g["elo1"])
        gap = loser_elo - winner_elo
        if gap < UPSET_MIN_GAP:
            continue
        winner, loser = (g["p1"], g["p2"]) if p1_won else (g["p2"], g["p1"])
        gw, gl = (g["g1"], g["g2"]) if p1_won else (g["g2"], g["g1"])
        upsets.append({
            "winner": winner, "loser": loser, "score": [gw, gl], "ot": g["ot"],
            "stage": stage_names.get(g["stage"], ""), "gap": int(round(gap)),
            "winner_rating": int(round(winner_elo)), "loser_rating": int(round(loser_elo)),
        })
    upsets.sort(key=lambda u: -u["gap"])

    player_ids = sorted({g["p1"] for g in games} | {g["p2"] for g in games})
    dates.sort()
    start_date = _clean(details.get("date")) or (dates[0] if dates else "")
    url = _clean(details.get("url")) or _clean(tournament_url)
    return {
        "id": int(tournament_id),
        "name": tournament_name or _clean_name(details.get("name")) or f"Tournament {tournament_id}",
        "date": start_date,
        "end_date": _end_date(start_date, _clean(details.get("end_date")), dates),
        "level": _clean(level) or None,
        "city": _clean(details.get("city")),
        "country": _clean(details.get("country")),
        "url": url if url.startswith(("https://", "http://")) else "",
        "source": _clean(source) or "th.sportscorpion.com",
        "games": len(games),
        "goals": int(sum(g["g1"] + g["g2"] for g in games)),
        "champion": champion,
        "runner_up": runner_up,
        "players": {str(pid): names.get(pid) or f"Player {pid}" for pid in player_ids},
        "linked": [pid for pid in player_ids if pid in linked_ids],
        "round_robin": round_robin,
        "brackets": brackets,
        "upsets": upsets[:UPSET_LIMIT],
        **(teams or {}),
    }


def build_team_results(
    team_rows: list, stage_names: Dict[object, str], source_teams: Optional[dict] = None,
) -> dict:
    """Teams, team standings, team playoff and the winning team of a team event.

    `team_rows` are (team match id, team 1, team 2, team 1 name, team 2 name, stage key,
    source stage, game) for each game, in playing order, with player 1 on team 1. A team
    match is won by the team that won more of its games (a draw when level), the way
    Sportscorpion decides it. Team matches then make up the standings (2 points for a won
    match, 1 for a drawn one, ties broken by games won minus lost) and the playoff, which
    is rebuilt from who beat whom like a player playoff. The champion is the winner of the
    playoff of the best round-robin team, else the leader of the last round robin when it is
    a single table. Checked against Sportscorpion's final standings of its 252 team events
    (December 2026), this names the winning team in 86%, none in 6% (a final the data has
    level, or several round-robin groups and no playoff) and the wrong team in 8%.

    With `source_teams` (Sportscorpion's own list of the event's team matches and its final
    standings, see load_source_team_results) the team matches are Sportscorpion's, with the
    team score it shows, so matches whose games were never typed in still count; and its
    final standings name the winning and runner-up team.
    """
    names: Dict[int, str] = {}
    members: Dict[int, Counter] = {}
    matches: Dict[int, dict] = {}
    for match_id, team1, team2, name1, name2, stage_key, stage, game in team_rows:
        names.setdefault(team1, name1 or f"Team {team1}")
        names.setdefault(team2, name2 or f"Team {team2}")
        members.setdefault(team1, Counter())[game["p1"]] += 1
        members.setdefault(team2, Counter())[game["p2"]] += 1
        match = matches.get(match_id)
        if match is None:
            match = matches[match_id] = {
                "stage": stage_key, "order": game["order"], "p1": team1, "p2": team2,
                "g1": 0, "g2": 0, "ot": False,
                "playoff": _plain(stage) == "playoff",
            }
        g1, g2 = (game["g1"], game["g2"]) if team1 == match["p1"] else (game["g2"], game["g1"])
        match["g1"] += g1 > g2
        match["g2"] += g2 > g1
    team_matches = list(matches.values())
    if source_teams and source_teams.get("matches"):
        for team, name in source_teams.get("names", {}).items():
            names.setdefault(team, name or f"Team {team}")
            members.setdefault(team, Counter())
        # Sportscorpion lists every team match; matches only the games know of (none, as
        # long as the two files come from the same scrape) keep their place after them.
        listed = {m["id"] for m in source_teams["matches"]}
        extra = [match for match_id, match in matches.items() if match_id not in listed]
        team_matches = []
        for order, item in enumerate(source_teams["matches"]):
            stage_key = (item["stage_id"], "playoff" if item["playoff"] else "round-robin")
            stage_names.setdefault(stage_key, "Playoff" if item["playoff"] else "Round-Robin")
            team_matches.append({
                "stage": stage_key, "order": order, "p1": item["p1"], "p2": item["p2"],
                "g1": item["g1"], "g2": item["g2"], "ot": item["ot"],
                "playoff": item["playoff"],
            })
        offset = len(team_matches)
        for match in extra:
            match["order"] += offset
        team_matches.extend(extra)

    stage_games: Dict[object, List[dict]] = {}
    for match in team_matches:
        if not match["playoff"]:
            stage_games.setdefault(match["stage"], []).append(match)
    round_robin = [
        {"name": stage_names.get(key) or "Round-robin", "groups": build_standings(items)}
        for key, items in stage_games.items()
    ]
    playoff = [match for match in team_matches if match["playoff"]]
    brackets = build_brackets(_series_from_games(playoff), stage_names) if playoff else []
    promote_main_bracket(brackets, round_robin)

    champion = runner_up = None
    main = [b for b in brackets if not b["secondary"]]
    if main:
        # The playoff of the best round-robin team decides, unless a bigger playoff is
        # left undecided (a final the data has level): then no team is named, rather than
        # a side playoff's winner.
        def size(bracket: dict) -> int:
            return len(bracket["other"]) + sum(len(r["series"]) for r in bracket["rounds"])

        if not any(b["champion"] is None and size(b) > size(main[0]) for b in main[1:]):
            champion, runner_up = main[0]["champion"], main[0]["runner_up"]
    elif round_robin and len(round_robin[-1]["groups"]) == 1:
        table = round_robin[-1]["groups"][0]
        champion = table[0]["id"] if table else None
        runner_up = table[1]["id"] if len(table) > 1 else None

    places = (source_teams or {}).get("places") or {}
    if places.get(1) is not None:
        for team in (places.get(1), places.get(2)):
            if team is not None:
                names.setdefault(team, (source_teams.get("names") or {}).get(team)
                                 or f"Team {team}")
                members.setdefault(team, Counter())
        champion, runner_up = places[1], places.get(2)
        # Show the playoff the winning team won first, as the ITHF table does for players.
        for bracket in brackets:
            if bracket["champion"] == champion and not bracket["secondary"]:
                move_to_front(brackets, bracket)
                break

    result = {
        "teams": {
            str(team): {
                "name": names[team],
                "players": [pid for pid, _ in sorted(members[team].items(),
                                                     key=lambda item: (-item[1], item[0]))],
            }
            for team in sorted(names)
        },
        "team_champion": champion,
        "team_runner_up": runner_up,
        "team_round_robin": round_robin,
        "team_brackets": brackets,
    }
    if source_teams and source_teams.get("matches"):
        result["team_scores"] = "source"
    return result


def _is_sportscorpion(source: object) -> bool:
    return _clean(source) in ("", "th.sportscorpion.com", "sportscorpion")


def load_source_team_results(team_matches_path, standings_path) -> Dict[int, dict]:
    """Sportscorpion's team matches and final team standings, per tournament id.

    {tournament id: {"matches": [...], "names": {team id: name}, "places": {1: team id,
    2: team id}}} from the scraper's team_matches.parquet (every team match with the team
    score on its page, also when no games were typed in) and tournament_final_standings.csv.
    Only finished matches with a score count. A missing or unreadable file gives nothing
    from it, so the build works with the games alone.
    """
    result: Dict[int, dict] = {}
    try:
        frame = pd.read_parquet(team_matches_path)
    except (FileNotFoundError, OSError, ValueError):
        frame = None
    columns = {"TeamMatchID", "TournamentID", "StageID", "StageType", "StageSequence",
               "RoundNumber", "PlayoffGameNumber", "Team1ID", "Team2ID", "Team1", "Team2",
               "Score1", "Score2", "Overtime", "Status"}
    if frame is not None and columns.issubset(frame.columns):
        frame = frame.loc[
            frame["Status"].astype("string").str.strip().str.casefold().eq("finished")
            & frame["Score1"].notna() & frame["Score2"].notna()
            & frame["Team1ID"].notna() & frame["Team2ID"].notna()
            & frame["TournamentID"].notna()
        ]
        frame = frame.sort_values(
            ["TournamentID", "StageSequence", "StageID", "RoundNumber", "PlayoffGameNumber",
             "TeamMatchID"],
            kind="mergesort", na_position="last",
        )
        for row in frame.itertuples(index=False):
            tid, team1, team2 = int(row.TournamentID), int(row.Team1ID), int(row.Team2ID)
            entry = result.setdefault(tid, {"matches": [], "names": {}, "places": {}})
            entry["names"].setdefault(team1, _clean_name(row.Team1))
            entry["names"].setdefault(team2, _clean_name(row.Team2))
            entry["matches"].append({
                "id": _opt_int(row.TeamMatchID),
                "stage_id": _opt_int(row.StageID),
                "playoff": _plain(row.StageType) == "playoff",
                "p1": team1, "p2": team2,
                "g1": int(row.Score1), "g2": int(row.Score2),
                "ot": _plain(row.Overtime) == "yes",
            })
    try:
        standings = pd.read_csv(standings_path)
    except (FileNotFoundError, OSError, ValueError):
        standings = None
    if standings is not None and {"TournamentID", "Place", "TeamID", "Name"}.issubset(
            standings.columns):
        for row in standings.itertuples(index=False):
            tid, place, team = (_opt_int(row.TournamentID), _opt_int(row.Place),
                                _opt_int(row.TeamID))
            if tid is None or team is None or place not in (1, 2):
                continue
            entry = result.setdefault(tid, {"matches": [], "names": {}, "places": {}})
            # A shared place (two teams 1st) names no single winner.
            entry["places"][place] = None if place in entry["places"] else team
            entry["names"].setdefault(team, _clean_name(row.Name))
    return result


def _group_rows(frame: pd.DataFrame):
    """(tournament id, row tuples) for each tournament in a prepare_rows frame."""
    current = None
    rows: list = []
    for row in zip(*(frame[column].tolist() for column in _ROW_COLUMNS)):
        tid = int(row[0])
        if tid != current:
            if rows:
                yield current, rows
            current, rows = tid, []
        rows.append(row)
    if rows:
        yield current, rows


def payload_from_frame(tournament_id, frame, names, linked_ids, details=None,
                       source_teams=None) -> dict:
    """build_tournament_payload for a frame of one tournament's games, in any order."""
    prepared = prepare_rows(frame)
    rows = list(zip(*(prepared[column].tolist() for column in _ROW_COLUMNS)))
    return build_tournament_payload(tournament_id, rows, names, linked_ids, details,
                                    source_teams)


# Tournaments whose date is wrong in the source, by tournament id. Both dates are in the
# tournament names on th.sportscorpion.com ("7-й этап 22.12.2010", "10-й этап, 19.01.2011").
DATE_OVERRIDES: Dict[int, str] = {
    75: "2010-12-22",
    80: "2011-01-19",
}

# Game scores the sources have wrong: {(tournament id, source match id): (goals player 1,
# goals player 2)}, in the source's player order.
SCORE_OVERRIDES: Dict[Tuple[int, str], Tuple[int, int]] = {
    # Bergensliga Spring 2026 #1, final game 3: entered as 5–34 (Nygård–Holmin). The ITHF
    # final table has Daniel Nygård as winner, so it was his game; 5–3 is the likely score.
    (7724, "2002515"): (5, 3),
}


# Open-class World and European Championships are level 1 whatever level their source gives
# (the sources leave most of them blank and some say 2 or 3). Individual open events only:
# team, women, junior, veteran, 55+ and kids events and side tournaments keep their level.
# Events that two sources both list carry both page ids, so the level holds whichever page
# keeps the games after deduplication.
LEVEL_OVERRIDES: Dict[int, str] = {
    tid: "1"
    for tid in (
        # World Championships
        608986931,  # 1989 Stockholm, VM 1988/89 Öppen
        12485137,  # 1992 Brno, VM 1991/92 Öppen
        656020053,  # 1993 Paris, VM 1993/94 Öppen
        886256885,  # 1995 Stockholm, VM 1994/95 Öppen
        159492969,  # 1997 Helsinki, VM 1996/97 Öppen
        717404252,  # 1999 Wilhelmshaven, VM 1998/99 Öppen
        868027884,  # 2001 Plzen, VM 2000/01 Öppen
        759572697,  # 2003 Zurich, VM 2002/03 Öppen
        95548115,  # 2005 Riga, VM 2004/05 Öppen
        879799439,  # 2007 Moscow, VM 2006/07 Öppen
        30561533,  # 2009 Budapest, VM 2008/09 Öppen
        857421270,  # 2011 Turku, VM 2010/11 Öppen
        376, 996002594,  # 2013 Stavanger (sportscorpion, bordshockey.net)
        893, 992619043,  # 2015 St Petersburg (sportscorpion, bordshockey.net)
        986967259,  # 2017 Liberec, VM 2016/17 Öppen
        41204007, 3382,  # 2019 Raubichi (bordshockey.net, sportscorpion)
        676880167, 4439,  # 2021 Tallinn (bordshockey.net, sportscorpion)
        601081923, 5857,  # 2023 Bryne (bordshockey.net, sportscorpion)
        742220984,  # 2025 Umeå, World Championships Open 2024/25 Öppen
        # European Championships
        37895951,  # 1990 Lund, EM 1990/91 Öppen
        895807194,  # 1992 Brno, EM 1991/92 Öppen
        414843228,  # 2006 Skalica, EM 2005/06 Öppen
        947320603,  # 2008 Riga, EM 2007/08 Öppen
        771391102,  # 2010 Västervik, EM 2009/10 Öppen
        564630976,  # 2012 Riga, EM 2011/12 Öppen
        593, 437237746, 606,  # 2014 Riga (sportscorpion, bordshockey.net)
        1267, 910409626,  # 2016 Tallinn (sportscorpion, bordshockey.net)
        491756190,  # 2018 Eskilstuna, EM 2017/18 Öppen
        997769417, 5133,  # 2022 Kranj (bordshockey.net, sportscorpion)
        6000000022,  # 2024 Valmiera (galdahokejs.lv)
        564473990, 8070,  # 2026 Lahr (bordshockey.net, sportscorpion)
    )
}

# Team events (national, club, pair and family teams) are level 10 whatever level their source
# gives, and the tournaments browse page leaves them out. Sportscorpion marks them with type
# "Team"; the other sources have no type, so their names are checked too: "Team(s)" in English,
# "Lag" in Swedish and Norwegian (a whole word, so "Lagos League" is no team) and the Swedish
# "Nationscupen".
TEAM_LEVEL = "10"
_TEAM_EVENT_NAME_RE = re.compile(r"\bteams?\b|\blag\b|\bnationscup")


def is_team_event(name: object, tournament_type: object = None) -> bool:
    """Whether a tournament is a team event, by its source type or its name."""
    if _plain(tournament_type) == "team":
        return True
    return bool(_TEAM_EVENT_NAME_RE.search(_plain(name)))


def load_tournament_details(metadata_path) -> Dict[int, dict]:
    """Date, place and source link per tournament from the scraper's metadata CSV."""
    try:
        frame = pd.read_csv(metadata_path)
    except (FileNotFoundError, OSError):
        return {}
    columns = {"TournamentID", "Name", "Date", "EndDate", "City", "Country", "DetailURL"}
    if not columns.issubset(frame.columns):
        return {}
    details = {}
    for row in frame[list(columns)].itertuples(index=False):
        tid = _opt_int(row.TournamentID)
        if tid is None:
            continue
        details[tid] = {
            "name": _clean(row.Name),
            "date": _clean(row.Date)[:10],
            "end_date": _clean(row.EndDate)[:10],
            "city": _clean(row.City),
            "country": _clean(row.Country),
            "url": _clean(row.DetailURL),
        }
        if tid in DATE_OVERRIDES:
            details[tid]["date"] = details[tid]["end_date"] = DATE_OVERRIDES[tid]
    return details


# Tournaments share files by id % TOURNAMENT_BUCKETS, keeping the deployment well under
# Cloudflare Pages' per-site file limit. public/js/tournament-page.js and
# functions/tournament.js read the same buckets.
TOURNAMENT_BUCKETS = 1000


def tournament_bucket(tournament_id: int) -> int:
    return int(tournament_id) % TOURNAMENT_BUCKETS


def mark_partial_pages(
    payloads: Dict[int, dict], merged_into: Dict[int, Tuple[int, int]]
) -> None:
    """Point a page that holds only part of an event at the event's full page.

    When two sources report one event, the shared games go to one source's tournament
    (see deduplicate_overlapping_source_matches) and the games only the other source has
    stay on a page of their own. When that page kept fewer games than it gave away, it is
    a fragment: its "champion" would just be whoever won the fragment, so it names none
    and gets `part_of`, the full event's page.
    """
    def is_fragment(tournament_id: int) -> bool:
        full_id, moved = merged_into.get(tournament_id, (None, 0))
        payload = payloads.get(tournament_id)
        return full_id in payloads and payload is not None and moved > payload["games"]

    for tournament_id, payload in payloads.items():
        if not is_fragment(tournament_id):
            continue
        # With three sources the full event can itself be a fragment of a third one.
        full_id, seen = merged_into[tournament_id][0], {tournament_id}
        while is_fragment(full_id) and merged_into[full_id][0] not in seen:
            seen.add(full_id)
            full_id = merged_into[full_id][0]
        full = payloads[full_id]
        payload["champion"] = payload["runner_up"] = None
        for bracket in payload["brackets"] + payload.get("team_brackets", []):
            bracket["champion"] = bracket["runner_up"] = None
        if "teams" in payload:
            payload["team_champion"] = payload["team_runner_up"] = None
        payload["part_of"] = {
            "id": full["id"], "name": full["name"], "date": full["date"], "games": full["games"],
        }


def moved_pages(
    payloads: Dict[int, dict], merged_into: Dict[int, Tuple[int, int]]
) -> Dict[int, int]:
    """{tournament id: page id} for tournaments that gave all their games to another
    source's page, so a link to the old page can still reach the event."""
    moved = {}
    for tournament_id, (full_id, _) in merged_into.items():
        if tournament_id in payloads:
            continue
        seen = {tournament_id}
        while full_id not in payloads and full_id in merged_into and full_id not in seen:
            seen.add(full_id)
            full_id = merged_into[full_id][0]
        if full_id in payloads:
            moved[tournament_id] = int((payloads[full_id].get("part_of") or {}).get("id", full_id))
    return moved


ITHF_TOURNAMENT_URL = "https://stiga.trefik.cz/ithf/ranking/tournament.aspx?id={}"


def load_ithf_tournaments(path) -> Dict[int, dict]:
    """{site tournament id: ITHF link entry} from data/ithf-tournaments.json, which
    scripts/ithf_match.py writes. A missing or broken file means no links."""
    try:
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return ithf_entries(raw)


def ithf_entries(raw: object) -> Dict[int, dict]:
    """The valid entries of a parsed ithf-tournaments.json."""
    if not isinstance(raw, dict):
        return {}
    return {int(tid): entry for tid, entry in raw.items()
            if isinstance(entry, dict) and str(tid).isdigit()
            and str(entry.get("ithf", "")).isdigit()}


def _name_key(name: object) -> str:
    text = unicodedata.normalize("NFKD", str(name or "")).encode("ascii", "ignore").decode()
    return " ".join(sorted(re.sub(r"[^a-z ]", " ", text.lower()).split()))


def _ithf_player(place: Optional[list], payload: dict,
                 ranking_ids: Dict[int, int]) -> Optional[int]:
    """The site player id of an ITHF final-table entry [place, ITHF id, name, site id]."""
    if not place:
        return None
    _, ithf_id, name, site_id = (list(place) + [None] * 4)[:4]
    players = payload["players"]
    for pid in (site_id, ranking_ids.get(ithf_id)):
        if pid is not None and str(pid) in players:
            return int(pid)
    key = _name_key(name)
    found = [int(pid) for pid, player in players.items() if key and _name_key(player) == key]
    return found[0] if len(found) == 1 else None


def apply_ithf(payload: dict, entry: Optional[dict],
               ranking_ids: Optional[Dict[int, int]] = None) -> Optional[str]:
    """Link the page to its ITHF ranking tournament and let the ITHF final table settle
    the champion.

    When the ITHF winner won another playoff on the page, that playoff becomes the main
    one. When the ITHF winner won no playoff here (a round robin the ITHF tie-breaks
    differently, or a source with the final the wrong way round), the champion and
    runner-up come from the ITHF table and `result_source` says so. Only the event's main
    page is settled this way, never a page that holds part of an event. Returns "bracket",
    "ithf" or None for what changed.
    """
    if not entry or not str(entry.get("ithf", "")).isdigit():
        return None
    payload["ithf"] = {"id": int(entry["ithf"]), "name": str(entry.get("name") or "")}
    if not entry.get("main") or payload.get("part_of") or payload.get("team_event"):
        return None
    ranking_ids = ranking_ids or {}
    places = {p[0]: p for p in entry.get("places") or [] if p}
    winner = _ithf_player(places.get(1), payload, ranking_ids)
    if winner is None or winner == payload["champion"]:
        return None
    for bracket in payload["brackets"]:
        if bracket["champion"] == winner and not bracket["secondary"]:
            move_to_front(payload["brackets"], bracket)
            payload["champion"], payload["runner_up"] = winner, bracket["runner_up"]
            return "bracket"
    runner_up = _ithf_player(places.get(2), payload, ranking_ids)
    payload["champion"] = winner
    payload["runner_up"] = runner_up if runner_up != winner else None
    payload["result_source"] = "ithf"
    return "ithf"


def build_tournament_files(
    matches: pd.DataFrame,
    names: Dict[int, str],
    linked_ids: set,
    details: Dict[int, dict],
    write,
    out_dir,
    merged_into: Optional[Dict[int, Tuple[int, int]]] = None,
    ithf: Optional[Dict[int, dict]] = None,
    ranking_ids: Optional[Dict[int, int]] = None,
    link_new=None,
    team_ids: Iterable[int] = (),
    source_teams: Optional[Dict[int, dict]] = None,
) -> List[dict]:
    """Write data/t/{bucket}.json files ({id: tournament}); return the index entries.

    `ithf` is load_ithf_tournaments' {site id: entry}; `ranking_ids` maps ITHF player ids to
    site player ids. `link_new(payloads, ithf)` (ithf_match.link_new in the daily build)
    returns links for tournaments that have none yet; a failure there only skips the new
    links. All links are written to data/ithf-tournaments.json for the next run.

    Team events (`team_ids`, plus any page with team matches) are won by a team: their pages
    get `team_event`, and when the source has no teams they name no champion at all, since
    the player with the most wins did not win the event.
    """
    frame = matches.loc[matches["tournament_id"].notna()]
    frame = prepare_rows(frame.join(compute_pre_game_ratings(frame)))
    payloads: Dict[int, dict] = {}
    for tournament_id, rows in _group_rows(frame):
        payloads[int(tournament_id)] = build_tournament_payload(
            tournament_id, rows, names, linked_ids, details.get(tournament_id),
            (source_teams or {}).get(int(tournament_id)),
        )
    team_ids = {int(tid) for tid in team_ids}
    for tournament_id, payload in payloads.items():
        if tournament_id in team_ids or "teams" in payload:
            payload["team_event"] = True
            payload["champion"] = payload["runner_up"] = None
    mark_partial_pages(payloads, merged_into or {})
    ithf = dict(ithf or {})
    if link_new is not None:
        try:
            new = link_new(payloads, ithf)
        except Exception as error:  # the ITHF site is down or changed: keep the old links
            print(f"Warning: could not look up new ITHF tournaments: {error}")
            new = {}
        ithf.update({int(tid): entry for tid, entry in new.items()})
        print(f"Linked {len(new)} new tournaments to the ITHF ranking.")
    settled = Counter()
    for tournament_id, payload in payloads.items():
        settled[apply_ithf(payload, (ithf or {}).get(tournament_id), ranking_ids)] += 1
    if ithf:
        linked = sum(1 for payload in payloads.values() if payload.get("ithf"))
        print(f"Linked {linked} tournaments to the ITHF ranking; the ITHF final table moved "
              f"the main playoff on {settled['bracket']} and set the champion on "
              f"{settled['ithf']}.")
    index = []
    buckets: Dict[int, dict] = {}
    for tournament_id, full_id in moved_pages(payloads, merged_into or {}).items():
        buckets.setdefault(tournament_bucket(tournament_id), {})[str(tournament_id)] = {
            "id": tournament_id, "moved_to": full_id,
        }
    for tournament_id, payload in payloads.items():
        buckets.setdefault(tournament_bucket(tournament_id), {})[str(tournament_id)] = payload
        index.append({
            "id": payload["id"],
            "name": payload["name"],
            "date": payload["date"],
            "end_date": payload["end_date"],
            "level": payload["level"],
            "city": payload["city"],
            "country": payload["country"],
            "games": payload["games"],
            "players": len(payload["players"]),
            "champion": payload["champion"],
            "runner_up": payload["runner_up"],
            "part_of": (payload.get("part_of") or {}).get("id"),
        })
    for bucket, payloads_in_bucket in buckets.items():
        write(out_dir / f"{bucket}.json", payloads_in_bucket)
    if ithf:
        write(out_dir.parent / "ithf-tournaments.json",
              {str(tid): ithf[tid] for tid in sorted(ithf)})
    index.sort(key=lambda t: (t["date"] or "", t["id"]), reverse=True)
    return index


def build_tournament_list(
    index: List[dict], names: Dict[int, str], linked_ids: set, hidden_ids: Iterable[int] = (),
) -> dict:
    """data/tournament-list.json: every tournament page for the tournaments browse page, newest
    first, with its winner and runner-up.

    Each row is a list in `fields` order, with the champion and runner-up as player ids (or
    null) looked up in `players` ({id: [name, has a player page]}), and end_date left empty for
    one-day events, which keeps the file small with thousands of events. Pages that hold only
    the games one source has of an event another page shows in full are left out, so no event
    is listed twice. Tournaments in `hidden_ids` (team events) are left out too.
    """
    hidden = {int(tid) for tid in hidden_ids}
    players: Dict[str, list] = {}

    def finalist(pid) -> Optional[int]:
        if pid is None:
            return None
        pid = int(pid)
        players.setdefault(str(pid), [names.get(pid) or f"Player {pid}", pid in linked_ids])
        return pid

    rows = []
    for entry in index:
        if entry.get("part_of") or int(entry["id"]) in hidden:
            continue
        date = entry["date"] or ""
        end_date = entry.get("end_date") or ""
        rows.append([
            entry["id"], entry["name"], date, "" if end_date == date else end_date,
            entry["level"], entry.get("city") or "", entry["country"] or "",
            entry["games"], entry["players"],
            finalist(entry["champion"]), finalist(entry.get("runner_up")),
        ])
    return {
        "fields": [
            "id", "name", "date", "end_date", "level", "city", "country", "games", "players",
            "champion", "runner_up",
        ],
        "players": players,
        "tournaments": rows,
    }
