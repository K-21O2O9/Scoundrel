    // ──────────────────────────────────────────────
    //  STATE & PROFILE
    // ──────────────────────────────────────────────
    let state = {
        hp: 20,
        deck: [],
        room: [],
        equippedWeapon: null,
        weaponDurability: null,
        potionsDrunkThisRoom: 0,
        cardsResolvedThisRoom: 0,
        lastRoomFleed: false,
        gameActive: false,
        dungeonArchetype: "",
        score: 0,
        floorsThisCycle: 0,
        timerSecondsLeft: 60,
    };

    let musicMuted = false;

    let userProfile = JSON.parse(localStorage.getItem('scoundrel_profile') || JSON.stringify({
        name: 'Scoundrel',
        bestFloor: 0,
        highestScore: 0
    }));

    function saveProfileLocal() {
        localStorage.setItem('scoundrel_profile', JSON.stringify(userProfile));
    }

    let timerInterval = null;
    const TIMER_TOTAL = 60;
    const FLOORS_PER_CYCLE = 7;

    function getBestScore() {
        return parseInt(localStorage.getItem('scoundrel_best_score') || userProfile.highestScore || '0', 10);
    }
    function setBestScore(v) {
        localStorage.setItem('scoundrel_best_score', String(v));
        userProfile.highestScore = Math.max(userProfile.highestScore, v);
        saveProfileLocal();
    }

    const CARD_TYPES = {
        SPADES:   { icon: '♠', type: 'monster', label: 'Monster' },
        CLUBS:    { icon: '♣', type: 'monster', label: 'Monster' },
        DIAMONDS: { icon: '♦', type: 'weapon',  label: 'Weapon'  },
        HEARTS:   { icon: '♥', type: 'potion',  label: 'Potion'  }
    };

    function initDeck() {
        let cards = [];
        const ranks = [2,3,4,5,6,7,8,9,10,11,12,13,14];
        const archetypes = ["The Horde","The Catacombs","The Alchemist's Vault"];
        state.dungeonArchetype = archetypes[Math.floor(Math.random() * archetypes.length)];

        for (const [suitName, meta] of Object.entries(CARD_TYPES)) {
            for (let rank of ranks) {
                if ((suitName === 'DIAMONDS' || suitName === 'HEARTS') && rank > 10) continue;
                let rankModifier = rank;

                if (state.dungeonArchetype === "The Horde") {
                    if (meta.type === 'monster' && rank > 11) continue;
                    if (meta.type === 'weapon'  && rank > 8)  continue;
                } else if (state.dungeonArchetype === "The Catacombs") {
                    if (meta.type === 'potion' && rank > 7) rankModifier = Math.max(2, rank - 3);
                } else if (state.dungeonArchetype === "The Alchemist's Vault") {
                    if (meta.type === 'monster') rankModifier = Math.min(14, rank + 1);
                }

                cards.push({ rank: rankModifier, suit: meta.icon, type: meta.type, label: meta.label, id: Math.random().toString(36).substring(2,9) });
            }
        }

        if (state.dungeonArchetype === "The Horde") {
            for (let i=0;i<4;i++) cards.push({ rank: Math.floor(Math.random()*4)+2, suit:'♠', type:'monster', label:'Monster', id: Math.random().toString() });
        } else if (state.dungeonArchetype === "The Alchemist's Vault") {
            for (let i=0;i<3;i++) cards.push({ rank: Math.floor(Math.random()*5)+4, suit:'♥', type:'potion',  label:'Potion',  id: Math.random().toString() });
        }

        for (let i = cards.length-1; i > 0; i--) {
            const j = Math.floor(Math.random()*(i+1));
            [cards[i], cards[j]] = [cards[j], cards[i]];
        }
        state.deck = cards;
    }

    function getRankName(rank) {
        if (rank===11) return 'J';
        if (rank===12) return 'Q';
        if (rank===13) return 'K';
        if (rank===14) return 'A';
        return rank;
    }

    // ──────────────────────────────────────────────
    //  NAVIGATION & MENUS
    // ──────────────────────────────────────────────
    function initMainMenu() {
        stopTimer();
        hideGameOver();
        document.getElementById('main-menu-container').style.display = 'flex';
        document.getElementById('game-container').style.display = 'none';
    }

    function startPlay() {
        document.getElementById('main-menu-container').style.display = 'none';
        document.getElementById('game-container').style.display = 'flex';
        
        // Start playing music on game start if not muted
        const audio = document.getElementById('bg-music');
        if (!musicMuted) {
            audio.play().catch(e => console.log("Audio play blocked by browser policy."));
        }

        initGame();
    }

    function returnToMainMenu() {
        stopTimer();
        state.gameActive = false;
        hideGameOver();
        initMainMenu();
    }

    function toggleMusic() {
        musicMuted = !musicMuted;
        const btn = document.getElementById('btn-music-toggle');
        const audio = document.getElementById('bg-music');
        
        if (musicMuted) {
            audio.pause();
            btn.textContent = '🔇 Music: OFF';
        } else {
            audio.play().catch(e => console.log("Audio play blocked by browser policy."));
            btn.textContent = '🎵 Music: ON';
        }
    }

    function openProfileModal() {
        document.getElementById('profile-name-input').value = userProfile.name;
        document.getElementById('profile-stat-score').textContent = userProfile.highestScore;
        document.getElementById('profile-stat-floor').textContent = userProfile.bestFloor;
        document.getElementById('profile-modal').style.display = 'flex';
    }

    function saveAndCloseProfile() {
        const nameInput = document.getElementById('profile-name-input').value.trim();
        if (nameInput) {
            userProfile.name = nameInput;
        }
        saveProfileLocal();
        document.getElementById('profile-modal').style.display = 'none';
    }

    // ──────────────────────────────────────────────
    //  TIMER
    // ──────────────────────────────────────────────
    function startTimer(isResuming = false) {
        if (timerInterval) clearInterval(timerInterval);
        
        if (!isResuming) {
            state.timerSecondsLeft = TIMER_TOTAL;
        }
        
        updateTimerDisplay();
        timerInterval = setInterval(tickTimer, 1000);
    }

    function tickTimer() {
        if (!state.gameActive) {
            stopTimer();
            return;
        }

        state.timerSecondsLeft--;
        updateTimerDisplay();

        if (state.timerSecondsLeft <= 0) {
            stopTimer();
            state.gameActive = false;
            renderEngine();
            triggerGameOver('time', "Time's up! The dungeon devoured you.");
        }
    }

    function stopTimer() {
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
    }

    function updateTimerDisplay() {
        const el   = document.getElementById('display-timer');
        const bar  = document.getElementById('timer-bar');
        const pct  = Math.max(0, state.timerSecondsLeft / TIMER_TOTAL * 100);
        el.textContent = state.timerSecondsLeft + 's';
        el.classList.toggle('warn', state.timerSecondsLeft <= 15);
        bar.style.width = pct + '%';
        bar.style.background = state.timerSecondsLeft <= 15
            ? 'var(--color-monster)'
            : state.timerSecondsLeft <= 30
                ? 'var(--color-gold)'
                : 'var(--color-potion)';
    }

    // ──────────────────────────────────────────────
    //  GAME ACTIONS
    // ──────────────────────────────────────────────
    function initGame() {
        hideGameOver();
        stopTimer();
        initDeck();
        state.hp = 20;
        state.equippedWeapon = null;
        state.weaponDurability = null;
        state.room = [];
        state.gameActive = true;
        state.score = 0;
        state.floorsThisCycle = 0;
        state.timerSecondsLeft = TIMER_TOTAL;
        fillRoom();
        renderEngine();
        startTimer();
    }

    function fillRoom() {
        state.potionsDrunkThisRoom = 0;
        state.cardsResolvedThisRoom = 0;
        seedCardRestStates();
        while (state.room.length < 4 && state.deck.length > 0) {
            state.room.push({ card: state.deck.shift(), resolved: false });
        }
    }

    function renderEngine() {
        document.getElementById('display-hp').innerText = `${state.hp}/20`;
        document.getElementById('display-weapon').innerText = state.equippedWeapon ? `${getRankName(state.equippedWeapon.rank)}${state.equippedWeapon.suit}` : 'None';
        document.getElementById('display-durability').innerText = state.weaponDurability ? `Requires targets ≤ ${state.weaponDurability-1}` : (state.equippedWeapon ? 'Pristine Weapon Edge' : 'N/A');
        document.getElementById('display-progress').innerText = `Resolved: ${state.cardsResolvedThisRoom}/3`;
        document.getElementById('display-archetype').innerText = state.dungeonArchetype;
        document.getElementById('display-score').innerText = state.score;
        document.getElementById('display-floor').innerText = `${state.floorsThisCycle}/7`;
        document.getElementById('display-best').innerText  = getBestScore();
        updateTimerDisplay();

        const container = document.getElementById('room-deck-slots');
        container.innerHTML = '';

        state.room.forEach((item, index) => {
            const wrap  = document.createElement('div');
            const frame = document.createElement('div');

            if (item.resolved) {
                frame.className = 'card-frame resolved';
                const deadRot = (Math.random() - 0.5) * 8;
                frame.style.transform = `rotate(${deadRot}deg) scale(0.93)`;
            } else {
                frame.className = `card-frame ${item.card.type}`;
                frame.innerHTML = `
                    <div class="card-top">
                        <span>${getRankName(item.card.rank)}</span>
                        <span>${item.card.suit}</span>
                    </div>
                    <div class="card-art-center">${item.card.suit}</div>
                    <div class="card-label-bottom">${item.card.label} (${item.card.rank})</div>
                `;
                frame.onclick = () => { handleInteraction(index); };
                requestAnimationFrame(() => attachCardPhysics(frame, index));
            }
            wrap.appendChild(frame);
            container.appendChild(wrap);
        });

        const activeCount = state.room.filter(c => !c.resolved).length;
        document.getElementById('btn-flee').disabled    = state.lastRoomFleed || state.cardsResolvedThisRoom > 0 || activeCount < 4;
        document.getElementById('btn-advance').disabled = state.cardsResolvedThisRoom < 3 && activeCount > 0;
    }

    function handleInteraction(index) {
        if (!state.gameActive) return;
        const card = state.room[index].card;
        const wrapper = document.getElementById('modal-options-wrapper');
        wrapper.innerHTML = '';
        document.getElementById('modal-title').innerText = `${card.label} Encounter`;

        if (card.type === 'weapon') {
            document.getElementById('modal-desc').innerText = `Equip this ${getRankName(card.rank)}♦ weapon asset? Existing armaments are permanently broken.`;
            createModalBtn('Equip Weapon Asset', () => executeWeapon(index));
        } else if (card.type === 'potion') {
            const used = state.potionsDrunkThisRoom >= 1;
            document.getElementById('modal-desc').innerText = used ? "Over-consumption penalty: No health restoration." : `Consume potion matrix to restore up to ${card.rank} hit points.`;
            createModalBtn(used ? 'Discard Potion' : 'Drink Healing Potion', () => executePotion(index));
        } else if (card.type === 'monster') {
            document.getElementById('modal-desc').innerText = `Threat Value: ${card.rank} Attack Units.`;
            const canUseWeapon = state.equippedWeapon && (state.weaponDurability === null || card.rank < state.weaponDurability);
            const wpnDamage = state.equippedWeapon ? Math.max(0, card.rank - state.equippedWeapon.rank) : card.rank;
            const weaponBtn = createModalBtn(`Slay with Weapon (Take ${wpnDamage} DMG)`, () => executeMonsterWeapon(index));
            if (!canUseWeapon) weaponBtn.disabled = true;
            createModalBtn(`Engage Barehanded (Take ${card.rank} DMG)`, () => executeMonsterBarehanded(index));
        }

        createModalBtn('Retreat', closeModal, true);
        document.getElementById('action-modal').style.display = 'flex';
    }

    function createModalBtn(text, clickEvent, isSecondary=false) {
        const btn = document.createElement('button');
        btn.innerText = text;
        if (!isSecondary) btn.className = 'primary';
        btn.onclick = () => { closeModal(); clickEvent(); };
        document.getElementById('modal-options-wrapper').appendChild(btn);
        return btn;
    }

    function closeModal() { document.getElementById('action-modal').style.display = 'none'; }

    function executeWeapon(index) {
        state.equippedWeapon = state.room[index].card;
        state.weaponDurability = null;
        resolveCard(index, `Equipped weapon: ${state.equippedWeapon.rank}♦`, 'var(--color-weapon)');
    }

    function executePotion(index) {
        const card = state.room[index].card;
        if (state.potionsDrunkThisRoom === 0) {
            const pre = state.hp;
            state.hp = Math.min(20, state.hp + card.rank);
            state.potionsDrunkThisRoom++;
            resolveCard(index, `Healed +${state.hp-pre} HP.`, 'var(--color-potion)');
        } else {
            resolveCard(index, `Excess potion consumed.`, 'var(--text-muted)');
        }
    }

    function executeMonsterBarehanded(index) {
        const card = state.room[index].card;
        state.hp -= card.rank;
        resolveCard(index, `Barehanded combat. Sustained ${card.rank} DMG.`, 'var(--color-monster)');
    }

    function executeMonsterWeapon(index) {
        const card = state.room[index].card;
        const dmg  = Math.max(0, card.rank - state.equippedWeapon.rank);
        state.hp  -= dmg;
        state.weaponDurability = card.rank;
        resolveCard(index, `Weapon strike. Sustained ${dmg} DMG.`, 'var(--color-gold)');
    }

    function resolveCard(index, logMsg, color) {
        state.room[index].resolved = true;
        state.cardsResolvedThisRoom++;
        appendLog(logMsg, color);
        postActionCheck();
    }

    function fleeRoom() {
        const remaining = state.room.filter(c => !c.resolved).map(c => c.card);
        state.deck.push(...remaining);
        state.room = [];
        state.lastRoomFleed = true;
        appendLog('Fled area. Room items mixed into deck.', 'var(--color-gold)');
        fillRoom();
        renderEngine();
    }

    function advanceRoom() {
        state.score++;
        state.floorsThisCycle++;
        userProfile.bestFloor = Math.max(userProfile.bestFloor, state.floorsThisCycle);
        saveProfileLocal();
        appendLog(`Floor cleared! Score: ${state.score}`, 'var(--color-potion)');

        if (state.floorsThisCycle >= FLOORS_PER_CYCLE) {
            state.floorsThisCycle = 0;
            stopTimer();
            startTimer();
            appendLog('7 floors cleared! Timer reset.', 'var(--color-gold)');
        }

        state.room = state.room.filter(c => !c.resolved);
        state.lastRoomFleed = false;
        fillRoom();
        renderEngine();
        postActionCheck();
    }

    function appendLog(text, color='var(--text-main)') {
        const box  = document.getElementById('ticker-console');
        const line = document.createElement('div');
        line.className   = 'ticker-line';
        line.style.color = color;
        line.innerText   = `> ${text}`;
        box.appendChild(line);
        box.scrollTop = box.scrollHeight;
    }

    function postActionCheck() {
        if (state.hp <= 0) {
            state.hp = 0;
            state.gameActive = false;
            stopTimer();
            renderEngine();
            triggerGameOver('death', 'Your health reached zero.');
            return;
        }
        const monstersLeft = state.deck.filter(c=>c.type==='monster').length
                           + state.room.filter(c=>!c.resolved && c.card.type==='monster').length;
        if (monstersLeft === 0) {
            state.gameActive = false;
            stopTimer();
            renderEngine();
            triggerGameOver('clear', `Threat purged. Score: ${state.score}`);
            return;
        }
        renderEngine();
    }

    function triggerGameOver(type, reason) {
        let isNewBest = false;
        if (state.score > getBestScore()) {
            setBestScore(state.score);
            isNewBest = true;
        }

        const titles   = { death:'GAME OVER', clear:'DUNGEON CLEAR', time:'TIME\'S UP' };
        const skulls   = { death:'☠️', clear:'🏆', time:'⏳' };
        const classes  = { death:'death', clear:'clear', time:'time' };

        const titleEl  = document.getElementById('go-title');
        titleEl.textContent = titles[type];
        titleEl.className   = `go-title ${classes[type]}`;
        document.getElementById('go-skull').textContent  = skulls[type];
        document.getElementById('go-reason').textContent = reason;
        document.getElementById('go-score').textContent  = state.score;
        document.getElementById('go-hp').textContent     = Math.max(0, state.hp);
        document.getElementById('go-best').textContent   = getBestScore();

        const badge = document.getElementById('new-best-badge');
        badge.classList.toggle('shown', isNewBest);

        for (let i=0;i<3;i++) document.getElementById(`go-stat-${i}`).classList.remove('shown');

        const overlay = document.getElementById('gameover-overlay');
        const card    = document.getElementById('gameover-card');
        overlay.style.display = 'flex';
        card.classList.remove('shown');

        requestAnimationFrame(() => {
            overlay.classList.add('visible');
            setTimeout(() => card.classList.add('shown'), 50);
            [0,1,2].forEach(i => setTimeout(() => document.getElementById(`go-stat-${i}`).classList.add('shown'), 600 + i*120));
        });

        if (type === 'clear') spawnParticles();
    }

    function hideGameOver() {
        const overlay = document.getElementById('gameover-overlay');
        const card    = document.getElementById('gameover-card');
        overlay.classList.remove('visible');
        card.classList.remove('shown');
        overlay.style.display = 'none';
        stopParticles();
    }

    function restartFromGameOver() {
        hideGameOver();
        initGame();
    }

    // ──────────────────────────────────────────────
    //  PARTICLES
    // ──────────────────────────────────────────────
    let particleRAF = null;
    let particles   = [];

    function spawnParticles() {
        const canvas = document.getElementById('particles-canvas');
        canvas.style.display = 'block';
        canvas.width  = window.innerWidth;
        canvas.height = window.innerHeight;
        const ctx = canvas.getContext('2d');
        particles = [];
        const colors = ['#fbbf24','#10b981','#3b82f6','#f43f5e','#a78bfa'];
        for (let i=0;i<80;i++) {
            particles.push({
                x: Math.random()*canvas.width,
                y: Math.random()*canvas.height*0.6,
                vx: (Math.random()-0.5)*4,
                vy: (Math.random()-0.5)*4 - 2,
                r: Math.random()*5+2,
                color: colors[Math.floor(Math.random()*colors.length)],
                alpha: 1,
                decay: Math.random()*0.015+0.008
            });
        }
        function frame() {
            ctx.clearRect(0,0,canvas.width,canvas.height);
            particles.forEach(p => {
                p.x += p.vx; p.y += p.vy; p.vy += 0.06;
                p.alpha -= p.decay;
                ctx.globalAlpha = Math.max(0, p.alpha);
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI*2);
                ctx.fill();
            });
            ctx.globalAlpha = 1;
            particles = particles.filter(p => p.alpha > 0);
            if (particles.length > 0) particleRAF = requestAnimationFrame(frame);
            else canvas.style.display = 'none';
        }
        particleRAF = requestAnimationFrame(frame);
    }

    function stopParticles() {
        cancelAnimationFrame(particleRAF);
        const canvas = document.getElementById('particles-canvas');
        canvas.style.display = 'none';
        particles = [];
    }

    // ──────────────────────────────────────────────
    //  SAVE / LOAD
    // ──────────────────────────────────────────────
    function saveGame() {
        localStorage.setItem('scoundrel_v4_save', JSON.stringify(state));
        appendLog('Game saved. Time recorded: ' + state.timerSecondsLeft + 's', 'var(--color-potion)');
    }

    function loadGame() {
        const raw = localStorage.getItem('scoundrel_v4_save');
        if (!raw) {
            appendLog('No save data found.', 'var(--color-monster)');
            return;
        }

        document.getElementById('main-menu-container').style.display = 'none';
        document.getElementById('game-container').style.display = 'flex';

        stopTimer();
        state = JSON.parse(raw);
        renderEngine();

        if (state.gameActive) {
            startTimer(true); 
            appendLog('Game loaded. Resuming countdown...', 'var(--color-weapon)');
        } else {
            appendLog('Loaded a finished game.', 'var(--text-muted)');
        }
    }

    // ──────────────────────────────────────────────
    //  PHYSICS
    // ──────────────────────────────────────────────
    let cardRestStates = [];
    function seedCardRestStates() {
        cardRestStates = [0,1,2,3].map(i => {
            const sign = i % 2 === 0 ? -1 : 1;
            const mag  = 4 + Math.random() * 8;
            const rot  = sign * mag + (Math.random() - 0.5) * 3;
            const tx   = (Math.random() - 0.5) * 10;
            const ty   = (Math.random() - 0.5) * 8;
            const sc   = 0.96 + Math.random() * 0.06;
            return { rot, tx, ty, sc };
        });
    }

    const cardSprings = new WeakMap();
    function attachCardPhysics(el, slotIndex) {
        if (!cardRestStates[slotIndex]) return;
        const rest = cardRestStates[slotIndex];
        const spring = {
            rot: rest.rot, tx: rest.tx, ty: rest.ty, sc: rest.sc,
            vRot: 0, vTx: 0, vTy: 0, vSc: 0,
            tRot: rest.rot, tTx: rest.tx, tTy: rest.ty, tSc: rest.sc,
            rest, hovering: false, raf: null, el, pxNorm: 0, pyNorm: 0,
        };
        cardSprings.set(el, spring);
        const dealRot = rest.rot + (Math.random() - 0.5) * 25;
        spring.rot = dealRot;
        spring.ty  = -60;
        spring.sc  = 0.7;
        spring.vTy = 3;
        startSpring(spring);
        el.addEventListener('pointerenter', e => onCardEnter(spring, el, e));
        el.addEventListener('pointermove',  e => onCardMove(spring, el, e));
        el.addEventListener('pointerleave', e => onCardLeave(spring, el));
        el.addEventListener('pointerdown',  e => onCardDown(spring, el, e));
        el.addEventListener('pointerup',    e => onCardUp(spring, el));
    }

    function onCardEnter(spring, el, e) {
        spring.hovering = true;
        el.classList.add('lifting');
        spring.tSc = 1.1; spring.tTy = -18; spring.tRot = 0;
        startSpring(spring);
    }

    function onCardMove(spring, el, e) {
        if (!spring.hovering) return;
        const rect = el.getBoundingClientRect();
        spring.pxNorm = ((e.clientX - rect.left) / rect.width  - 0.5) * 2;
        spring.pyNorm = ((e.clientY - rect.top)  / rect.height - 0.5) * 2;
        spring.tRot = spring.pxNorm * 6;
        spring.tTx  = spring.pxNorm * 8;
        spring.tTy  = -18 + spring.pyNorm * 4;
    }

    function onCardLeave(spring, el) {
        spring.hovering = false;
        el.classList.remove('lifting');
        spring.tRot = spring.rest.rot; spring.tTx = spring.rest.tx;
        spring.tTy = spring.rest.ty; spring.tSc = spring.rest.sc;
        spring.vRot += (spring.rest.rot - spring.rot) * 0.15;
        spring.vTy  += 2;
    }

    function onCardDown(spring, el, e) {
        spring.tSc = spring.hovering ? 1.04 : spring.rest.sc * 0.97;
        spring.vSc = -0.04;
    }

    function onCardUp(spring, el) {
        if (spring.hovering) spring.tSc = 1.1;
    }

    function startSpring(spring) {
        if (spring.raf) return;
        spring.raf = requestAnimationFrame(() => tickSpring(spring));
    }

    function tickSpring(spring) {
        const K = 0.18, D = 0.72, KS = 0.22, DS = 0.75;
        const applySpring = (cur, vel, target, k, d) => {
            const force = (target - cur) * k;
            const newVel = (vel + force) * d;
            return { val: cur + newVel, vel: newVel };
        };
        let r = applySpring(spring.rot, spring.vRot, spring.tRot, K, D);
        let tx = applySpring(spring.tx, spring.vTx, spring.tTx, K, D);
        let ty = applySpring(spring.ty, spring.vTy, spring.tTy, K, D);
        let sc = applySpring(spring.sc, spring.vSc, spring.tSc, KS, DS);
        spring.rot = r.val; spring.vRot = r.vel;
        spring.tx = tx.val; spring.vTx = tx.vel;
        spring.ty = ty.val; spring.vTy = ty.vel;
        spring.sc = sc.val; spring.vSc = sc.vel;
        if (!spring.el.classList.contains('resolved')) {
            spring.el.style.transform = `translate(${spring.tx.toFixed(2)}px, ${spring.ty.toFixed(2)}px) rotate(${spring.rot.toFixed(3)}deg) scale(${spring.sc.toFixed(4)})`;
        }
        const settled = [Math.abs(spring.rot-spring.tRot)<0.02, Math.abs(spring.tx-spring.tTx)<0.05, Math.abs(spring.ty-spring.tTy)<0.05, Math.abs(spring.sc-spring.tSc)<0.001].every(Boolean);
        if (settled) spring.raf = null; else spring.raf = requestAnimationFrame(() => tickSpring(spring));
    }

    window.onload = initMainMenu;
