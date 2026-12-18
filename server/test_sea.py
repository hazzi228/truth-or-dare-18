"""Прогон партии за двух игроков против локального сервера: python test_sea.py"""
import asyncio, json, sys
import aiohttp

URL = sys.argv[1] if len(sys.argv) > 1 else "ws://127.0.0.1:8110/ws"

BOARD_M = [{"k": "hoodie", "x": 1, "y": 1, "v": 0}, {"k": "pants", "x": 7, "y": 0, "v": 1}, {"k": "tee", "x": 2, "y": 4, "v": 1},
           {"k": "belt", "x": 5, "y": 6, "v": 0}, {"k": "socks", "x": 8, "y": 5, "v": 1}, {"k": "cap", "x": 6, "y": 9, "v": 0},
           {"k": "watch", "x": 0, "y": 9, "v": 0}, {"k": "tank", "x": 4, "y": 3, "v": 1}, {"k": "boxers", "x": 0, "y": 6, "v": 1}]
BOARD_F = [{"k": "hoodie", "x": 0, "y": 8, "v": 0}, {"k": "jeans", "x": 5, "y": 2, "v": 0}, {"k": "top", "x": 9, "y": 4, "v": 1},
           {"k": "bra", "x": 2, "y": 2, "v": 1}, {"k": "panties", "x": 5, "y": 5, "v": 0}, {"k": "socks", "x": 7, "y": 8, "v": 0},
           {"k": "earrings", "x": 0, "y": 0, "v": 0}, {"k": "cap", "x": 9, "y": 0, "v": 0}, {"k": "stockings", "x": 0, "y": 4, "v": 1}]


async def main():
    async with aiohttp.ClientSession() as s:
        a = await s.ws_connect(URL); b = await s.ws_connect(URL)
        async def recv(ws, want=None):
            while True:
                m = json.loads((await ws.receive()).data)
                if want is None or m.get("t") == want:
                    return m
        await a.send_json({"t": "create", "token": "A" * 32, "name": "Игорь", "g": "m", "level": 3})
        st = await recv(a, "state"); code = st["code"]; print("room", code, st["phase"])
        await b.send_json({"t": "join", "token": "B" * 32, "name": "Кармен", "g": "f", "code": code})
        st = await recv(b, "state"); print("joined", st["phase"], st["foe"]["name"])
        c = await s.ws_connect(URL)
        await c.send_json({"t": "join", "token": "C" * 32, "name": "Лишний", "g": "m", "code": code})
        print("third:", (await recv(c))["m"])
        bad = [dict(BOARD_M[0]), *BOARD_M[1:]]; bad[0]["x"] = 6        # касается штанов
        await a.send_json({"t": "place", "items": bad}); print("bad place:", (await recv(a, "error"))["m"])
        await a.send_json({"t": "place", "items": BOARD_M}); await recv(a, "state")
        await b.send_json({"t": "place", "items": BOARD_F})
        st = await recv(b, "state")
        while st["phase"] != "battle": st = await recv(b, "state")
        while (await recv(a, "state"))["phase"] != "battle": pass
        print("phase", st["phase"], "turn", st["turn"], "ev", st.get("ev"))
        # A стреляет по всем клеткам B, B — мимо по пустым клеткам
        cells_f = {(it["x"] + (0 if it["v"] else j), it["y"] + (j if it["v"] else 0)) for it in BOARD_F
                   for j in range(dict(hoodie=4, jeans=3, top=3, bra=2, panties=2, socks=2, earrings=1, cap=1, stockings=2)[it["k"]])}
        empty = [(x, y) for x in range(10) for y in range(10)]
        turn = st["turn"]; sunk = 0; shots = 0
        while True:
            if turn == 0:
                x, y = cells_f.pop()
                await a.send_json({"t": "shot", "x": x, "y": y})
            else:
                x, y = empty.pop(0)
                while (x, y) in {(1,1),(2,1),(3,1),(4,1)}: x, y = empty.pop(0)
                await b.send_json({"t": "shot", "x": x, "y": y})
            sa = await recv(a, "state"); await recv(b, "state"); shots += 1
            ev = sa["ev"]
            if ev["res"] == "sunk": sunk += 1
            turn = sa["turn"]
            if sa["phase"] == "over":
                print("over: winner", sa["winner"], "sunk", sunk, "shots", shots, "foeSunk", len(sa["foeSunk"]))
                break
        # реванш и переподключение
        await a.send_json({"t": "rematch"}); await recv(a, "state"); await recv(b, "state")
        await b.send_json({"t": "rematch"}); st = await recv(b, "state"); print("rematch ->", st["phase"])
        await b.close()
        st = await recv(a, "state"); print("partner offline seen:", st["foe"]["online"] is False)
        b2 = await s.ws_connect(URL)
        await b2.send_json({"t": "hello", "token": "B" * 32, "code": code})
        st = await recv(b2, "state"); print("reconnect ok:", st["you"] == 1, st["phase"])
        await b2.send_json({"t": "ping", "ts": 1}); print("pong:", (await recv(b2, "pong"))["ts"])

asyncio.run(main())
