"""Сервер комнат для режима «Морской бой 18+».

Одна комната = ровно 2 игрока. Сервер хранит расстановки и сам считает каждый выстрел,
поэтому поле соперника никто не видит, а результат приходит обоим одновременно.
После любого изменения каждому игроку уходит его полное состояние (state) — так переподключение
и «догонялки» после обрыва связи работают сами собой.
"""
import asyncio
import json
import logging
import os
import random
import secrets
import time

from aiohttp import WSMsgType, web

PORT = int(os.environ.get("PORT", "8110"))
MAX_ROOMS = 500
ROOM_TTL = 3 * 3600          # комната живёт 3 часа без активности
CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # без 0/O и 1/I

# Набор одежды: уровни 1..3 добавляют вещи. У парня и девушки поровну клеток (8 / 16 / 20).
SETS = {
    "m": [[("cap", 1), ("watch", 1), ("socks", 2), ("hoodie", 4)],
          [("tee", 3), ("pants", 3), ("belt", 2)],
          [("tank", 2), ("boxers", 2)]],
    "f": [[("earrings", 1), ("cap", 1), ("socks", 2), ("hoodie", 4)],
          [("top", 3), ("jeans", 3), ("stockings", 2)],
          [("bra", 2), ("panties", 2)]],
}

log = logging.getLogger("sea")
rooms: dict[str, "Room"] = {}


# В каком порядке снимается одежда: от верхней к белью. Сбитая «вешалка» = следующая вещь по списку.
ORDER = {
    "m": ["cap", "watch", "hoodie", "belt", "tee", "socks", "pants", "tank", "boxers"],
    "f": ["earrings", "cap", "hoodie", "top", "socks", "jeans", "stockings", "bra", "panties"],
}


def kit(g: str, level: int) -> list[tuple[str, int]]:
    return [it for tier in SETS[g][:level] for it in tier]


def clothes(g: str, level: int) -> list[str]:
    have = {k for k, _ in kit(g, level)}
    return [k for k in ORDER[g] if k in have]


def fleet(level: int) -> list[tuple[str, int]]:
    """Вешалки-корабли: размеры одинаковые у обоих игроков."""
    sizes = sorted((n for _, n in kit("m", level)), reverse=True)
    return [(f"s{i}", n) for i, n in enumerate(sizes)]


def clean_name(s) -> str:
    s = " ".join(str(s or "").split())[:20]
    return s or "Игрок"


class Player:
    def __init__(self, token: str, name: str, g: str):
        self.token, self.name, self.g = token, name, g
        self.ws: web.WebSocketResponse | None = None
        self.board: list[dict] | None = None    # [{k,x,y,n,v,hits}]
        self.ready = False
        self.shots: dict[tuple, str] = {}       # мои выстрелы по сопернику: (x,y) -> miss|hit
        self.lost: list[str] = []               # какие вещи уже сняты с меня
        self.rematch = False

    @property
    def online(self) -> bool:
        return self.ws is not None and not self.ws.closed

    def reset(self):
        self.board, self.ready, self.shots, self.lost, self.rematch = None, False, {}, [], False


class Room:
    def __init__(self, code: str, level: int):
        self.code, self.level = code, level
        self.players: list[Player | None] = [None, None]
        self.phase = "lobby"        # lobby -> place -> battle -> over
        self.turn = 0
        self.winner: int | None = None
        self.started = self.ended = 0.0
        self.touched = time.time()

    def idx(self, token: str) -> int | None:
        for i, p in enumerate(self.players):
            if p and p.token == token:
                return i
        return None

    def foe(self, i: int) -> Player | None:
        return self.players[1 - i]

    # --- что видит игрок i ---
    def view(self, i: int) -> dict:
        me, foe = self.players[i], self.foe(i)
        foe_sunk = [it_pub(it) for it in (foe.board or []) if it.get("cloth")] if foe else []
        return {
            "t": "state", "code": self.code, "level": self.level, "phase": self.phase,
            "you": i, "turn": self.turn, "winner": self.winner,
            "started": self.started, "ended": self.ended, "now": time.time(),
            "me": {"name": me.name, "g": me.g, "ready": me.ready, "lost": me.lost, "rematch": me.rematch,
                   "board": [dict(it_pub(it), hits=sorted(it["hits"])) for it in (me.board or [])],
                   "kit": clothes(me.g, self.level)},
            "fleet": fleet(self.level),
            "foe": None if not foe else {"name": foe.name, "g": foe.g, "online": foe.online, "ready": foe.ready,
                                         "lost": foe.lost, "rematch": foe.rematch, "kit": clothes(foe.g, self.level)},
            "myShots": [[x, y, r] for (x, y), r in me.shots.items()],
            "foeShots": [[x, y, r] for (x, y), r in foe.shots.items()] if foe else [],
            "foeSunk": foe_sunk,
        }

    async def push(self, ev: dict | None = None):
        self.touched = time.time()
        for i, p in enumerate(self.players):
            if p and p.online:
                msg = self.view(i)
                if ev:
                    msg["ev"] = ev
                try:
                    await p.ws.send_str(json.dumps(msg, ensure_ascii=False))
                except Exception:
                    pass


def it_pub(it: dict) -> dict:
    return {"k": it["k"], "x": it["x"], "y": it["y"], "n": it["n"], "v": it["v"], "cloth": it.get("cloth")}


def validate_board(items, level: int) -> list[dict] | None:
    """Проверка расстановки: нужный набор, в пределах поля, без пересечений и касаний."""
    if not isinstance(items, list):
        return None
    need = sorted(fleet(level))
    got, board, owner = [], [], {}
    for raw in items:
        if not isinstance(raw, dict):
            return None
        k, x, y, v = raw.get("k"), raw.get("x"), raw.get("y"), bool(raw.get("v"))
        n = dict(fleet(level)).get(k)
        if n is None or not all(isinstance(c, int) for c in (x, y)):
            return None
        cells = [(x, y + j) if v else (x + j, y) for j in range(n)]
        if any(not (0 <= cx < 10 and 0 <= cy < 10) for cx, cy in cells):
            return None
        got.append((k, n))
        board.append({"k": k, "x": x, "y": y, "n": n, "v": v, "cells": cells, "hits": set()})
    if sorted(got) != need:
        return None
    for bi, it in enumerate(board):
        for c in it["cells"]:
            owner[c] = bi
    for bi, it in enumerate(board):
        for cx, cy in it["cells"]:
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    o = owner.get((cx + dx, cy + dy))
                    if o is not None and o != bi:
                        return None
    return board


async def handle(ws: web.WebSocketResponse, me: dict, msg: dict):
    t = msg.get("t")
    token = me.get("token")

    if t == "ping":
        await ws.send_str(json.dumps({"t": "pong", "ts": msg.get("ts")}))
        return

    if t == "hello":                                     # переподключение к своей комнате
        token = str(msg.get("token") or "")[:64]
        me["token"] = token
        room = rooms.get(str(msg.get("code") or "").upper())
        i = room.idx(token) if room and token else None
        if i is None:
            await ws.send_str(json.dumps({"t": "noroom"}))
            return
        me["room"] = room
        room.players[i].ws = ws
        await room.push({"type": "online", "who": i})
        return

    if not token:
        token = me["token"] = str(msg.get("token") or "")[:64] or secrets.token_hex(16)

    if t == "create":
        if len(rooms) >= MAX_ROOMS:
            await ws.send_str(json.dumps({"t": "error", "m": "Сервер переполнен, попробуйте через пару минут"}))
            return
        g = "f" if msg.get("g") == "f" else "m"
        level = min(3, max(1, int(msg.get("level") or 3)))
        code = "".join(random.choice(CODE_ABC) for _ in range(4))
        while code in rooms:
            code = "".join(random.choice(CODE_ABC) for _ in range(4))
        room = rooms[code] = Room(code, level)
        p = room.players[0] = Player(token, clean_name(msg.get("name")), g)
        p.ws = ws
        me["room"] = room
        await room.push()
        return

    if t == "join":
        room = rooms.get(str(msg.get("code") or "").upper().strip())
        if not room:
            await ws.send_str(json.dumps({"t": "error", "m": "Комната не найдена. Проверьте код"}))
            return
        i = room.idx(token)
        if i is None:
            if room.players[1] is None:
                i = 1
            elif room.players[0] is None:
                i = 0
            else:
                await ws.send_str(json.dumps({"t": "error", "m": "В этой комнате уже играют двое"}))
                return
            room.players[i] = Player(token, clean_name(msg.get("name")), "f" if msg.get("g") == "f" else "m")
        room.players[i].ws = ws
        me["room"] = room
        if room.phase == "lobby" and all(room.players):
            room.phase = "place"
        await room.push({"type": "joined", "who": i})
        return

    room: Room | None = me.get("room")
    if not room:
        return
    i = room.idx(token)
    if i is None:
        return
    p, foe = room.players[i], room.foe(i)

    if t == "place" and room.phase == "place":
        board = validate_board(msg.get("items"), room.level)
        if board is None:
            await ws.send_str(json.dumps({"t": "error", "m": "Расстановка не подходит: вещи не должны касаться"}))
            return
        p.board, p.ready = board, True
        if foe and foe.ready:
            room.phase, room.turn = "battle", random.randint(0, 1)
            room.started, room.ended = time.time(), 0.0
            await room.push({"type": "start"})
        else:
            await room.push({"type": "ready", "who": i})
        return

    if t == "unready" and room.phase == "place":
        p.ready = False
        await room.push()
        return

    if t == "shot":
        x, y = msg.get("x"), msg.get("y")
        if not (room.phase == "battle" and room.turn == i and foe and foe.board) or \
                not (isinstance(x, int) and isinstance(y, int) and 0 <= x < 10 and 0 <= y < 10) or (x, y) in p.shots:
            # ход не принят — отдаём свежее состояние, чтобы экран не «завис»
            await ws.send_str(json.dumps(dict(room.view(i), ev={"type": "resync", "x": x, "y": y}), ensure_ascii=False))
            return
        target = next((it for it in foe.board if (x, y) in it["cells"]), None)
        ev = {"type": "shot", "by": i, "x": x, "y": y}
        if not target:
            p.shots[(x, y)] = "miss"
            room.turn = 1 - i
            ev["res"] = "miss"
        else:
            p.shots[(x, y)] = "hit"
            target["hits"].add((x, y))
            ev["res"] = "hit"
            if len(target["hits"]) == target["n"]:
                target["cloth"] = clothes(foe.g, room.level)[len(foe.lost)]
                foe.lost.append(target["cloth"])
                ev["res"], ev["item"] = "sunk", it_pub(target)
                ev["left"] = len(foe.board) - len(foe.lost)
                if ev["left"] == 0:
                    room.phase, room.winner, room.ended = "over", i, time.time()
        await room.push(ev)
        return

    if t == "rematch" and room.phase == "over":
        p.rematch = True
        if foe and foe.rematch:
            for q in room.players:
                q.reset()
            room.phase, room.winner, room.started, room.ended = "place", None, 0.0, 0.0
            await room.push({"type": "rematch"})
        else:
            await room.push()
        return

    if t == "leave":
        room.players[i] = None
        me["room"] = None
        if not any(room.players):
            rooms.pop(room.code, None)
            return
        for q in room.players:
            if q:
                q.reset()
        room.phase, room.winner, room.started, room.ended = "lobby", None, 0.0, 0.0
        await room.push({"type": "left", "who": i})
        return


async def ws_handler(request: web.Request):
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=16 * 1024)
    await ws.prepare(request)
    me: dict = {"room": None, "token": None}
    stamps: list[float] = []
    try:
        async for m in ws:
            if m.type != WSMsgType.TEXT:
                continue
            now = time.time()
            stamps = [s for s in stamps if now - s < 1] + [now]
            if len(stamps) > 25:                 # не больше 25 сообщений в секунду
                continue
            try:
                msg = json.loads(m.data)
            except ValueError:
                continue
            if isinstance(msg, dict):
                try:
                    await handle(ws, me, msg)
                except Exception:
                    log.exception("handle failed")
    finally:
        room: Room | None = me.get("room")
        if room:
            i = room.idx(me.get("token") or "")
            if i is not None and room.players[i].ws is ws:
                room.players[i].ws = None
                await room.push({"type": "offline", "who": i})
    return ws


async def janitor(app):
    async def loop():
        while True:
            await asyncio.sleep(300)
            now = time.time()
            for code, r in list(rooms.items()):
                if now - r.touched > ROOM_TTL and not any(p and p.online for p in r.players):
                    rooms.pop(code, None)
    task = asyncio.create_task(loop())
    yield
    task.cancel()


async def health(_):
    return web.json_response({"ok": True, "rooms": len(rooms)})


def make_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/ws", ws_handler)
    app.router.add_get("/", health)
    app.router.add_get("/health", health)
    app.cleanup_ctx.append(janitor)
    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    log.info("Запущен на порту %s", PORT)
    web.run_app(make_app(), host="127.0.0.1", port=PORT, print=None)
