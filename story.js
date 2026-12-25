/* Scroll story for index.html.
   The stage stays pinned while `t` (scroll measured in screens) runs from
   0 to 14.95. Every element's place is worked out from t alone, so the story
   plays the same forwards and backwards. The coin and the cities are on a canvas. */
(() => {
    const $ = s => document.querySelector(s);
    const $$ = s => [...document.querySelectorAll(s)];
    const root = document.documentElement;
    const story = $('.story'), stage = $('.stage'), canvas = $('.ink');
    const g = canvas.getContext('2d');
    const nameEl = $('.name'), letters = $$('.name b'), slot = $('.ring-coin'), note = $('.name-note');
    const intro = $('.intro'), pics = $$('.shots img'), steps = $$('.step');
    const cities = $$('.city'), finish = $('.finish'), scene = $('.face');
    const upright = matchMedia('(max-width: 760px), (max-aspect-ratio: 9/10)');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');

    const ORANGE = '#ffa56b', INK = '#15120f', PEACH = '#ffe8d9', CORAL = '#ffcba8', WHITE = '#ffffff';

    /* ---------- small maths ---------- */
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const mix = (a, b, k) => a + (b - a) * k;
    const span = (t, a, b) => clamp((t - a) / (b - a));
    const ease = (t, a, b) => { const k = span(t, a, b); return k * k * (3 - 2 * k); };
    const out = (t, a, b) => 1 - Math.pow(1 - span(t, a, b), 3);

    /* ---------- layout ---------- */
    let W, H, U, tall, open, inName, portrait, worlds, wheel;

    function measure() {
        W = stage.clientWidth;
        H = stage.clientHeight;
        tall = upright.matches;
        U = H / 900 * (tall ? 0.66 : 1);
        const dpr = Math.min(devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);

        letters.forEach(l => { l.style.transform = ''; });
        nameEl.style.fontSize = '100px';
        const widest = Math.max(...[...nameEl.children].map(l => l.offsetWidth));
        nameEl.style.fontSize = Math.min(W * 0.9 / widest * 100, H * 0.36) + 'px';
        const s = stage.getBoundingClientRect(), r = slot.getBoundingClientRect();
        inName = { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2, r: r.width / 2 };
        open = { x: W / 2, y: H / 2, r: Math.hypot(W, H) / 2 + 4 };

        // The app wheel: a giant O with the pictures around its rim. The app in
        // view sits at the left of the wheel, or at its top on upright screens.
        const h = H * (tall ? 0.5 : 0.74), wideW = tall ? W * 0.88 : Math.min(W * 0.5, H * 1.1);
        const big = tall ? Math.max(W * 1.2, H * 0.5) : H * 1.08;
        const ax = W * (tall ? 0.5 : 0.71), ay = H * (tall ? 0.67 : 0.52);
        wheel = {
            big, small: Math.min(W * 0.3, H * 0.31),
            x: tall ? ax : ax + big, y: tall ? ay + big : ay,
            from: tall ? -Math.PI / 2 : Math.PI, way: tall ? 1 : -1
        };
        pics.forEach(p => {
            const ratio = p.naturalWidth ? p.naturalWidth / p.naturalHeight : 0.5625;
            const w = ratio > 1 ? wideW : h * clamp(ratio, 0.5, 0.6);
            p.half = { w: w / 2, h: (ratio > 1 ? wideW / ratio : h) / 2 };
            p.style.width = w + 'px';
            p.style.height = p.half.h * 2 + 'px';
        });

        portrait = tall
            ? { x: W / 2, y: H * 0.32, r: Math.min(H * 0.2, W * 0.36) }
            : { x: W * 0.73, y: H * 0.53, r: Math.min(H * 0.36, W * 0.22) };
        // Where each city's own O sits on screen, and the size of its hole
        const cx = W * (tall ? 0.5 : 0.68), cy = H * (tall ? 0.585 : 0.5);
        const spot = (x, y, r) => ({ x: cx + x * U, y: cy + y * U, r: r * U });
        worlds = [
            { draw: lagos, cx, cy, door: spot(0, -165, 66) },
            { draw: abuja, cx, cy, door: spot(0, -62, 62) },
            { draw: ibadan, cx, cy, door: spot(0, -118, 60) },
            { draw: last, cx, cy }
        ];
        steps.forEach(e => { e.style.marginTop = tall ? '' : -e.offsetHeight / 2 + 'px'; });
        finish.style.marginTop = tall ? '' : -finish.offsetHeight / 2 + 'px';
    }

    /* ---------- drawing ---------- */
    function drawCoin(c) {
        g.save();
        g.translate(c.x, c.y);
        g.fillStyle = ORANGE;
        g.beginPath();
        g.arc(0, 0, c.r, 0, Math.PI * 2);
        if (c.hole > 0.002) { g.moveTo(c.r * c.hole, 0); g.arc(0, 0, c.r * c.hole, 0, Math.PI * 2); }
        g.fill('evenodd');
        if (c.mark > 0.002) { // a naira sign
            g.rotate(c.turn);
            g.globalAlpha = c.mark;
            g.strokeStyle = INK;
            g.lineWidth = c.r * 0.15;
            g.lineJoin = g.lineCap = 'round';
            const p = (x, y, start) => g[start ? 'moveTo' : 'lineTo'](x * c.r, y * c.r);
            g.beginPath();
            p(-0.3, 0.45, 1); p(-0.3, -0.45); p(0.3, 0.45); p(0.3, -0.45);
            p(-0.56, -0.13, 1); p(0.56, -0.13);
            p(-0.56, 0.13, 1); p(0.56, 0.13);
            g.stroke();
        }
        g.restore();
    }

    /* Each city is drawn around (0, 0) in units where the screen is 900 high.
       L is how far it must reach left and right to fill the screen. */
    const fill = (c, path) => { g.fillStyle = c; g.beginPath(); path(); g.fill(); };
    const line = (c, w, path) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); path(); g.stroke(); };
    const box = (c, x, y, w, h, r = 0) => fill(c, () => g.roundRect(x, y, w, h, r));
    const ring = (c, x, y, hole, wide) => line(c, wide, () => g.arc(x, y, hole + wide / 2 - 0.5, 0, Math.PI * 2));

    function lagos(L) {
        box(WHITE, -L, -1200, L * 2, 2400);
        ring(ORANGE, 0, -165, 66, 40); // the sun
        box(PEACH, -L, 190, L * 2, 1200);
        const cable = x => { const k = (((x + 230) % 460 + 460) % 460) / 230 - 1; return 175 - 45 - 195 * k * k; };
        line(INK, 3, () => { for (let x = -Math.ceil(L / 46) * 46; x < L; x += 46) { g.moveTo(x, 175); g.lineTo(x, cable(x)); } });
        line(INK, 7, () => { for (let x = -L; x <= L; x += 10) g.lineTo(x, cable(x)); });
        line(INK, 18, () => { for (let x = -230 - Math.ceil(L / 460) * 460; x < L; x += 460) { g.moveTo(x, -78); g.lineTo(x, 265); } });
        box(INK, -L, 168, L * 2, 17);
        // a boat and the water under it
        fill(ORANGE, () => { g.moveTo(-120, 305); g.lineTo(100, 305); g.lineTo(62, 352); g.lineTo(-88, 352); });
        fill(INK, () => { g.moveTo(-14, 292); g.lineTo(-14, 208); g.lineTo(66, 292); });
        line(INK, 6, () => [[-330, 262], [-190, 385], [150, 372], [250, 290], [430, 340], [-520, 330], [-60, 410], [560, 270], [-760, 280], [-650, 395]].forEach(([x, y]) => { g.moveTo(x, y); g.lineTo(x + 66, y); }));
    }

    function abuja(L) {
        box(INK, -L, -1200, L * 2, 2400);
        // the rock, behind the desk
        fill('#4a3d36', () => {
            g.moveTo(-480, 235);
            g.bezierCurveTo(-400, 190, -420, -190, -230, -235);
            g.bezierCurveTo(-60, -275, 190, -290, 300, -190);
            g.bezierCurveTo(420, -80, 400, 190, 500, 235);
        });
        line(INK, 7, () => { for (const [x, y] of [[-330, -60], [-285, -120], [330, -90], [372, 10]]) { g.moveTo(x, y); g.quadraticCurveTo(x + 16, y + 60, x + 2, y + 125); } });
        // a laptop on a call
        box(WHITE, -262, -180, 524, 340, 24);
        box(CORAL, -244, -162, 488, 304, 12);
        ring(WHITE, 0, -62, 62, 26);
        [[-52, WHITE], [0, ORANGE], [52, WHITE]].forEach(([x, c]) => fill(c, () => g.arc(x, 96, 19, 0, 7)));
        fill(PEACH, () => { g.moveTo(-262, 160); g.lineTo(262, 160); g.lineTo(330, 214); g.lineTo(-330, 214); });
        box(WHITE, -330, 212, 660, 16, 8);
        box(ORANGE, -L, 228, L * 2, 1200);
        box(INK, 372, 158, 56, 70, 10); // a cup
        ring(INK, 432, 190, 12, 9);
    }

    function ibadan(L) {
        box(ORANGE, -L, -1200, L * 2, 2400);
        // rows of roofs on the hills
        [[60, '#f28f50', 0], [150, '#d8733a', 55], [245, INK, 20]].forEach(([y, c, shift], row) => {
            const hill = x => y + 34 * Math.sin((x + shift * 6) / 170);
            fill(c, () => { g.moveTo(-L, 1300); for (let x = -L; x <= L + 20; x += 20) g.lineTo(x, hill(x)); g.lineTo(L, 1300); });
            for (let i = -Math.ceil(L / 118); i * 118 < L; i++) {
                const x = i * 118 + shift, h = hill(x) + 10;
                fill(c, () => { g.moveTo(x - 46, h - 34); g.lineTo(x, h - 76); g.lineTo(x + 46, h - 34); g.lineTo(x + 36, h - 34); g.lineTo(x + 36, h + 20); g.lineTo(x - 36, h + 20); g.lineTo(x - 36, h - 34); });
                if (row === 2) box(PEACH, x - 9, h - 24, 18, 22, 3);
            }
        });
        // the clock tower, with the flag on top
        box(WHITE, -98, -225, 196, 640);
        box(INK, -114, -240, 228, 20, 4);
        box(INK, -98, -8, 196, 12);
        for (const y of [50, 140, 230]) for (const x of [-52, 24]) box(INK, x, y, 28, 56, 14);
        ring(INK, 0, -118, 60, 20);
        line(INK, 8, () => { g.moveTo(0, -240); g.lineTo(0, -392); });
        fill(WHITE, () => { g.moveTo(4, -392); g.lineTo(168, -392); g.lineTo(142, -354); g.lineTo(168, -316); g.lineTo(4, -316); });
        g.fillStyle = INK;
        g.font = '700 32px "Space Grotesk", sans-serif';
        g.textBaseline = 'middle';
        g.fillText('NACOS', 18, -353);
    }

    function last(L) {
        box(WHITE, -L * 1.2, -1400, L * 2.4, 2800);
        const w = worlds[3], x = (portrait.x - w.cx) / U, y = (portrait.y - w.cy) / U, r = portrait.r / U;
        g.save();
        g.beginPath(); g.arc(x, y, r * 0.93, 0, 7); g.clip();
        if (scene.complete && scene.naturalWidth) g.drawImage(scene, x - r, y - r, r * 2, r * 2);
        g.restore();
        ring(ORANGE, x, y, r * 0.92, r * 0.08);
    }

    // Draw one city, scaled by s about the screen centre and moved to (x, y)
    function drawWorld(i, x, y, s) {
        const w = worlds[i];
        g.save();
        g.translate(x, y);
        g.scale(s, s);
        g.translate(w.cx - W / 2, w.cy - H / 2);
        g.scale(U, U);
        g.lineCap = g.lineJoin = 'round';
        w.draw((open.r + Math.abs(w.cx - W / 2)) / U + 60);
        g.restore();
    }

    /* Going through a door: its hole grows from the size drawn in city i to
       cover the screen, and the next city grows inside it to exactly fit. */
    function dive(i, e) {
        const d = worlds[i].door, full = open.r;
        const r = d.r * Math.pow(full / d.r, e);
        const k = (r - d.r) / (full - d.r);
        const x = mix(d.x, W / 2, k), y = mix(d.y, H / 2, k), s = r / d.r;
        if (e < 1) drawWorld(i, x - (d.x - W / 2) * s, y - (d.y - H / 2) * s, s);
        g.save();
        g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
        drawWorld(i + 1, x, y, r / full);
        g.restore();
    }

    /* ---------- the timeline ---------- */
    const show = (el, a) => { el.style.opacity = a; el.style.visibility = a > 0.003 ? 'visible' : 'hidden'; };
    const hop = (a, b, k, high) => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) - high * 4 * k * (1 - k), r: mix(a.r, b.r, k) });

    function frame(t) {
        // 1. The screen shrinks into the O of OLOWU
        const shrink = ease(t, 0.12, 1.25);
        const r = open.r * Math.pow(inName.r / open.r, shrink);
        const k = (r - inName.r) / (open.r - inName.r);
        let coin = { x: mix(inName.x, open.x, k), y: mix(inName.y, open.y, k), r };
        const small = coin.r / open.r;
        intro.style.transform = `translate(${coin.x - W / 2}px, ${coin.y - H / 2}px) scale(${small})`;
        show(intro, 1 - span(t, 0.5, 0.85));

        // 2. The name breaks up and the O drops out as a coin
        letters.forEach((l, i) => { l.style.transform = `translateY(${-H * ease(t, 1.9 + i * 0.03, 2.4 + i * 0.03)}px)`; });
        nameEl.style.visibility = t < 2.75 ? 'visible' : 'hidden';
        show(note, ease(t, 1.3, 1.5) * (1 - ease(t, 1.75, 1.95)));
        const middle = { x: W / 2, y: H / 2, r: inName.r * 0.8 };
        const drop = span(t, 1.95, 2.5);
        if (drop > 0) coin = hop(inName, middle, drop, H * 0.16);

        // 3. The coin grows into a giant wheel of apps. It turns to bring each
        //    app in, then pulls back to show them all and shuts into one O
        const grown = ease(t, 2.5, 3.2), back = ease(t, 8.45, 9.05), tuck = ease(t, 9.2, 9.6);
        const size = back > 0 ? wheel.big * Math.pow(wheel.small / wheel.big, back)
            : middle.r * Math.pow(wheel.big / middle.r, grown);
        const near = clamp((size - wheel.small) / (wheel.big - wheel.small));
        let turned = -1.6 * (1 - ease(t, 2.5, 3.3)) + 2.2 * ease(t, 8.45, 9.6);
        for (let i = 0; i < pics.length - 1; i++) turned += ease(t, 3.7 + i * 0.8, 4.2 + i * 0.8);
        const hub = { x: mix(W / 2, wheel.x, near), y: mix(H / 2, wheel.y, near) };
        const riding = t > 2.5 && t < 9.6;
        pics.forEach((p, i) => {
            const off = i - turned, bend = off * Math.PI * 2 / pics.length * wheel.way;
            const x = hub.x + Math.cos(wheel.from + bend) * size, y = hub.y + Math.sin(wheel.from + bend) * size;
            const s = size / wheel.big * (1 - 0.18 * near * clamp(Math.abs(off))) * (1 - tuck);
            const reach = Math.hypot(p.half.w, p.half.h) * s;
            const seen = riding && s > 0.004 && x > -reach && x < W + reach && y > -reach && y < H + reach;
            p.style.visibility = seen ? 'visible' : 'hidden';
            if (seen) p.style.transform = `translate(${x - p.half.w}px, ${y - p.half.h}px) rotate(${bend}rad) scale(${s})`;
        });
        steps.forEach((e, i) => {
            const a = i ? 3.22 + i * 0.8 : 3.12, b = i === steps.length - 1 ? 8.6 : 3.88 + i * 0.8;
            const inn = out(t, a, a + 0.22), gone = ease(t, b - 0.15, b);
            show(e, inn * (1 - gone));
            e.style.transform = `translateY(${40 * (1 - inn) - 40 * gone}px)`;
        });

        // 4. We fall through that O, then through
        //    the sun over Lagos, the call in Abuja and the clock in Ibadan
        const RIM = 0.62; // hole size compared with the whole coin
        const wide = open.r / RIM, fall = ease(t, 9.45, 10.3);
        if (riding || fall > 0) {
            // the pictures sit on the middle of the rim, so size is measured there
            const thin = mix(RIM, 0.9, ease(t, 2.5, 2.85) * (1 - tuck));
            const hole = thin * Math.max(ease(t, 2.5, 2.7), fall > 0 ? 1 : 0);
            const rim = size * 2 / (1 + thin);
            coin = { x: hub.x, y: hub.y, r: rim * Math.pow(wide / rim, fall), hole };
        } else {
            coin.hole = ease(t, 1.12, 1.35) * (1 - ease(t, 1.9, 2.1)) * 0.54;
        }
        coin.mark = ease(t, 2.05, 2.25) * (1 - ease(t, 2.45, 2.55));
        coin.turn = Math.PI * 2 * drop;

        [[10.2, 11], [11.6, 12.4], [13, 13.8]].forEach(([a, b], i) => {
            const inn = out(t, a, a + 0.25), gone = ease(t, b - 0.2, b);
            show(cities[i], inn * (1 - gone));
            cities[i].style.transform = `translateY(${40 * (1 - inn)}px) scale(${1 + gone * 0.5})`;
        });

        g.clearRect(0, 0, W, H);
        if (t >= 10.3) {
            const falls = [ease(t, 10.8, 11.7), ease(t, 12.2, 13.1), ease(t, 13.6, 14.5)];
            const i = falls[1] === 0 && falls[0] < 1 ? 0 : falls[2] === 0 && falls[1] < 1 ? 1 : 2;
            dive(i, falls[i]);
        } else {
            const iris = ease(t, 9.05, 9.45); // Lagos opens inside the O
            if (iris > 0) {
                const r = coin.r * coin.hole;
                g.save();
                g.beginPath(); g.arc(coin.x, coin.y, r * iris + 0.5, 0, 7); g.clip();
                drawWorld(0, coin.x, coin.y, r / open.r);
                g.restore();
            }
            drawCoin(coin);
        }

        // 5. The last O holds the whole story
        const done = out(t, 14.35, 14.65);
        show(finish, done);
        finish.style.transform = `translateY(${40 * (1 - done)}px)`;

        const past = scrollY > story.offsetTop + story.offsetHeight - 72;
        const dark = (t > 0.42 && t < 10.05) || (t > 11.45 && t < 12.85);
        if (past) delete root.dataset.tone; else root.dataset.tone = dark ? 'dark' : 'light';
    }

    /* ---------- running it ---------- */
    const LAST = 14.95, POSES = [0, 1.6, 3.45, 4.35, 5.15, 5.95, 6.75, 7.55, 8.35, 10.55, 11.95, 13.35, LAST];
    let now = 0, ticking = 0, before = 0;

    function goal() {
        const t = clamp((scrollY - story.offsetTop) / H, 0, LAST);
        return calm.matches ? POSES.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a) : t;
    }

    function tick(time) {
        const to = goal(), dt = Math.min(50, time - (before || time - 16));
        before = time;
        now = calm.matches || Math.abs(to - now) > 2.5 ? to : mix(now, to, 1 - Math.exp(-dt / 90));
        if (Math.abs(to - now) < 0.0005) now = to;
        frame(now);
        if (now === to) { ticking = 0; before = 0; } else ticking = requestAnimationFrame(tick);
    }

    const wake = () => { if (!ticking) ticking = requestAnimationFrame(tick); };
    const reset = () => { measure(); now = goal(); frame(now); };

    reset();
    document.fonts.ready.then(reset);
    // Reveal the story once the fonts are in, or after a second on a slow line
    Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1000))])
        .then(() => root.classList.remove('story-wait'));
    [scene, ...pics].forEach(p => p.addEventListener('load', reset));
    addEventListener('load', reset);
    addEventListener('resize', reset);
    addEventListener('scroll', wake, { passive: true });
})();
