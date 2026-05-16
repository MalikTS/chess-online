const PIECES = {
    K: 'K', Q: 'Q', R: 'R', B: 'B', N: 'N', P: 'P'
};

const COLORS = {
    WHITE: 'w',
    BLACK: 'b'
};

const UNICODE_PIECES = {
    K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙'
};

const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };

let board = [];
let turn = COLORS.WHITE;
let selectedCell = null;
let legalMoves = [];
let gameOver = false;
let history = [];

let castling = { wK: true, wQ: true, bK: true, bQ: true };

let enPassantTarget = null;

function initBoard() {
    board = Array.from({ length: 8 }, () => Array(8).fill(null));

    const backRow = [PIECES.R, PIECES.N, PIECES.B, PIECES.Q,
                     PIECES.K, PIECES.B, PIECES.N, PIECES.R];

    for (let c = 0; c < 8; c++) {
        board[0][c] = { type: backRow[c], color: COLORS.BLACK };
        board[1][c] = { type: PIECES.P, color: COLORS.BLACK };
        board[6][c] = { type: PIECES.P, color: COLORS.WHITE };
        board[7][c] = { type: backRow[c], color: COLORS.WHITE };
    }
}

function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function cloneBoard(b) {
    return b.map(row => row.map(cell => cell ? { ...cell } : null));
}

function findKing(b, color) {
    for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++)
            if (b[r][c] && b[r][c].type === PIECES.K && b[r][c].color === color)
                return [r, c];
    return null;
}

function pseudoMoves(b, r, c, epTarget) {
    const piece = b[r][c];
    if (!piece) return [];
    const moves = [];
    const color = piece.color;
    const enemy = color === COLORS.WHITE ? COLORS.BLACK : COLORS.WHITE;

    function addMove(tr, tc, special) {
        if (!inBounds(tr, tc)) return;
        const target = b[tr][tc];
        if (target && target.color === color) return;
        moves.push({ from: [r, c], to: [tr, tc], special: special || null });
    }

    function addSliding(dirs) {
        for (const [dr, dc] of dirs) {
            for (let i = 1; i < 8; i++) {
                const tr = r + dr * i, tc = c + dc * i;
                if (!inBounds(tr, tc)) break;
                const target = b[tr][tc];
                if (target) {
                    if (target.color === enemy) {
                        moves.push({ from: [r, c], to: [tr, tc] });
                    }
                    break;
                }
                moves.push({ from: [r, c], to: [tr, tc] });
            }
        }
    }

    switch (piece.type) {
        case PIECES.P: {
            const dir = color === COLORS.WHITE ? -1 : 1;
            const startRow = color === COLORS.WHITE ? 6 : 1;
            const promoRow = color === COLORS.WHITE ? 0 : 7;

            const fr = r + dir;
            if (inBounds(fr, c) && !b[fr][c]) {
                if (fr === promoRow) {
                    for (const pt of [PIECES.Q, PIECES.R, PIECES.B, PIECES.N]) {
                        moves.push({ from: [r, c], to: [fr, c], special: 'promotion', promoType: pt });
                    }
                } else {
                    moves.push({ from: [r, c], to: [fr, c] });
                }

                if (r === startRow) {
                    const fr2 = r + dir * 2;
                    if (!b[fr2][c]) {
                        moves.push({ from: [r, c], to: [fr2, c], special: 'double-push' });
                    }
                }
            }

            for (const dc of [-1, 1]) {
                const tc = c + dc;
                if (!inBounds(fr, tc)) continue;
                const target = b[fr][tc];
                if (target && target.color === enemy) {
                    if (fr === promoRow) {
                        for (const pt of [PIECES.Q, PIECES.R, PIECES.B, PIECES.N]) {
                            moves.push({ from: [r, c], to: [fr, tc], special: 'promotion', promoType: pt });
                        }
                    } else {
                        moves.push({ from: [r, c], to: [fr, tc] });
                    }
                }

                if (epTarget && epTarget[0] === fr && epTarget[1] === tc) {
                    moves.push({ from: [r, c], to: [fr, tc], special: 'en-passant' });
                }
            }
            break;
        }

        case PIECES.N: {
            for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
                addMove(r + dr, c + dc);
            }
            break;
        }

        case PIECES.B:
            addSliding([[-1,-1],[-1,1],[1,-1],[1,1]]);
            break;

        case PIECES.R:
            addSliding([[-1,0],[1,0],[0,-1],[0,1]]);
            break;

        case PIECES.Q:
            addSliding([[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]]);
            break;

        case PIECES.K: {
            for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
                addMove(r + dr, c + dc);
            }

            const row = color === COLORS.WHITE ? 7 : 0;

            if (r === row && c === 4) {
                const kSide = color === COLORS.WHITE ? 'wK' : 'bK';

                if (castling[kSide] && !b[row][5] && !b[row][6]
                    && b[row][7] && b[row][7].type === PIECES.R && b[row][7].color === color) {

                    if (!isSquareAttacked(b, row, 4, enemy)
                        && !isSquareAttacked(b, row, 5, enemy)
                        && !isSquareAttacked(b, row, 6, enemy)) {

                        moves.push({ from: [r, c], to: [row, 6], special: 'castle-k' });
                    }
                }

                const qSide = color === COLORS.WHITE ? 'wQ' : 'bQ';

                if (castling[qSide] && !b[row][3] && !b[row][2] && !b[row][1]
                    && b[row][0] && b[row][0].type === PIECES.R && b[row][0].color === color) {

                    if (!isSquareAttacked(b, row, 4, enemy)
                        && !isSquareAttacked(b, row, 3, enemy)
                        && !isSquareAttacked(b, row, 2, enemy)) {

                        moves.push({ from: [r, c], to: [row, 2], special: 'castle-q' });
                    }
                }
            }
            break;
        }
    }

    return moves;
}

function isSquareAttacked(b, r, c, byColor) {
    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            const p = b[row][col];

            if (!p || p.color !== byColor) continue;

            const moves = pseudoMoves(b, row, col, null);

            if (moves.some(m => m.to[0] === r && m.to[1] === c)) {
                return true;
            }
        }
    }

    return false;
}

function isInCheck(b, color) {
    const king = findKing(b, color);

    if (!king) return false;

    const enemy = color === COLORS.WHITE ? COLORS.BLACK : COLORS.WHITE;

    return isSquareAttacked(b, king[0], king[1], enemy);
}

function applyMove(b, move) {
    const nb = cloneBoard(b);

    const [fr, fc] = move.from;
    const [tr, tc] = move.to;

    const piece = nb[fr][fc];

    nb[tr][tc] = piece;
    nb[fr][fc] = null;

    switch (move.special) {
        case 'en-passant':
            nb[fr][tc] = null;
            break;

        case 'castle-k': {
            const row = tr;
            nb[row][5] = nb[row][7];
            nb[row][7] = null;
            break;
        }

        case 'castle-q': {
            const row = tr;
            nb[row][3] = nb[row][0];
            nb[row][0] = null;
            break;
        }

        case 'promotion':
            nb[tr][tc] = { type: move.promoType, color: piece.color };
            break;
    }

    return nb;
}

function getLegalMoves(b, r, c, epTarget) {
    const piece = b[r][c];

    if (!piece) return [];

    const pseudos = pseudoMoves(b, r, c, epTarget);

    return pseudos.filter(move => {
        const nb = applyMove(b, move);
        return !isInCheck(nb, piece.color);
    });
}

function allLegalMoves(b, color, epTarget) {
    const moves = [];

    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            if (b[r][c] && b[r][c].color === color) {
                moves.push(...getLegalMoves(b, r, c, epTarget));
            }
        }
    }

    return moves;
}

function updateCastling(move, piece) {
    if (piece.type === PIECES.K) {
        if (piece.color === COLORS.WHITE) {
            castling.wK = false;
            castling.wQ = false;
        } else {
            castling.bK = false;
            castling.bQ = false;
        }
    }

    if (piece.type === PIECES.R) {
        if (move.from[0] === 7 && move.from[1] === 0) castling.wQ = false;
        if (move.from[0] === 7 && move.from[1] === 7) castling.wK = false;
        if (move.from[0] === 0 && move.from[1] === 0) castling.bQ = false;
        if (move.from[0] === 0 && move.from[1] === 7) castling.bK = false;
    }

    if (move.to[0] === 0 && move.to[1] === 0) castling.bQ = false;
    if (move.to[0] === 0 && move.to[1] === 7) castling.bK = false;
    if (move.to[0] === 7 && move.to[1] === 0) castling.wQ = false;
    if (move.to[0] === 7 && move.to[1] === 7) castling.wK = false;
}

const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status');
const capturedWhiteEl = document.getElementById('captured-white');
const capturedBlackEl = document.getElementById('captured-black');
const modalOverlay = document.getElementById('modal-overlay');
const promotionPieces = document.getElementById('promotion-pieces');

let lastMove = null;

function renderBoard() {
    boardEl.innerHTML = '';

    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const cell = document.createElement('div');

            cell.className = 'chess__cell';

            cell.classList.add(
                (r + c) % 2 === 0
                    ? 'chess__cell--light'
                    : 'chess__cell--dark'
            );

            cell.dataset.row = r;
            cell.dataset.col = c;

            if (lastMove) {
                if (
                    (lastMove.from[0] === r && lastMove.from[1] === c) ||
                    (lastMove.to[0] === r && lastMove.to[1] === c)
                ) {
                    cell.classList.add('chess__cell--last-move');
                }
            }

            if (selectedCell &&
                selectedCell[0] === r &&
                selectedCell[1] === c) {

                cell.classList.add('chess__cell--selected');
            }

            const isLegal = legalMoves.find(
                m => m.to[0] === r && m.to[1] === c
            );

            if (isLegal) {
                if (board[r][c]) {
                    cell.classList.add('chess__cell--capture');
                } else {
                    cell.classList.add('chess__cell--move');
                }
            }

            const piece = board[r][c];

            if (
                piece &&
                piece.type === PIECES.K &&
                isInCheck(board, piece.color)
            ) {
                cell.classList.add('chess__cell--check');
            }

            if (piece) {
                const span = document.createElement('span');

                span.className = 'chess__piece';

                span.classList.add(
                    piece.color === COLORS.WHITE
                        ? 'chess__piece--white'
                        : 'chess__piece--black'
                );

                span.textContent = UNICODE_PIECES[piece.type];

                cell.appendChild(span);
            }

            cell.addEventListener('click', () => onCellClick(r, c));

            boardEl.appendChild(cell);
        }
    }
}

function updateStatus() {
    const moves = allLegalMoves(board, turn, enPassantTarget);

    const inCheck = isInCheck(board, turn);

    const name = turn === COLORS.WHITE
        ? 'белых'
        : 'черных';

    if (moves.length === 0) {
        gameOver = true;

        if (inCheck) {
            const winner = turn === COLORS.WHITE
                ? 'Чёрные'
                : 'Белые';

            statusEl.textContent = `Мат! ${winner} победили!`;

            statusEl.className = 'chess__status chess__status--win';
        } else {
            statusEl.textContent = 'Пат! Ничья.';

            statusEl.className = 'chess__status';
        }
    } else if (inCheck) {
        statusEl.textContent = `Шах! Ход ${name}`;

        statusEl.className = 'chess__status chess__status--check';
    } else {
        statusEl.textContent = `Ход ${name}`;

        statusEl.className = 'chess__status';
    }
}

function updateCaptured() {
    const allPieces = [];

    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            if (board[r][c]) {
                allPieces.push(board[r][c]);
            }
        }
    }

    const initial = {
        w: { P: 8, N: 2, B: 2, R: 2, Q: 1, K: 1 },
        b: { P: 8, N: 2, B: 2, R: 2, Q: 1, K: 1 }
    };

    const current = { w: {}, b: {} };

    for (const p of allPieces) {
        current[p.color][p.type] =
            (current[p.color][p.type] || 0) + 1;
    }

    const captured = { w: [], b: [] };

    for (const color of ['w', 'b']) {
        for (const type of ['Q', 'R', 'B', 'N', 'P']) {
            const count =
                initial[color][type] -
                (current[color][type] || 0);

            for (let i = 0; i < count; i++) {
                captured[color].push(type);
            }
        }
    }

    capturedBlackEl.innerHTML = captured.b.map(
        t => `<span class="chess__piece chess__piece--black">${UNICODE_PIECES[t]}</span>`
    ).join('');

    capturedWhiteEl.innerHTML = captured.w.map(
        t => `<span class="chess__piece chess__piece--white">${UNICODE_PIECES[t]}</span>`
    ).join('');
}

let pendingPromotion = null;

function onCellClick(r, c) {
    if (gameOver) return;

    if (pendingPromotion) return;

    const piece = board[r][c];

    if (selectedCell) {
        const move = legalMoves.find(
            m => m.to[0] === r && m.to[1] === c
        );

        if (move) {
            if (
                move.special === 'promotion' &&
                !move.promoType
            ) {
                const promos = legalMoves.filter(
                    m =>
                        m.to[0] === r &&
                        m.to[1] === c &&
                        m.special === 'promotion'
                );

                showPromotionModal(promos);

                return;
            }

            executeMove(move);

            return;
        }
    }

    if (piece && piece.color === turn) {
        selectedCell = [r, c];

        legalMoves = getLegalMoves(
            board,
            r,
            c,
            enPassantTarget
        );

        renderBoard();

        return;
    }

    selectedCell = null;
    legalMoves = [];

    renderBoard();
}

function executeMove(move) {
    history.push({
        board: cloneBoard(board),
        turn,
        castling: { ...castling },
        enPassantTarget: enPassantTarget
            ? [...enPassantTarget]
            : null,
        lastMove
    });

    const piece = board[move.from[0]][move.from[1]];

    if (move.special === 'en-passant') {
        board[move.from[0]][move.to[1]] = null;
    }

    board[move.to[0]][move.to[1]] = piece;

    board[move.from[0]][move.from[1]] = null;

    if (move.special === 'castle-k') {
        const row = move.to[0];

        board[row][5] = board[row][7];

        board[row][7] = null;
    }

    if (move.special === 'castle-q') {
        const row = move.to[0];

        board[row][3] = board[row][0];

        board[row][0] = null;
    }

    if (move.special === 'promotion') {
        board[move.to[0]][move.to[1]] = {
            type: move.promoType,
            color: piece.color
        };
    }

    updateCastling(move, piece);

    if (move.special === 'double-push') {
        const midRow =
            (move.from[0] + move.to[0]) / 2;

        enPassantTarget = [midRow, move.to[1]];
    } else {
        enPassantTarget = null;
    }

    lastMove = move;

    selectedCell = null;

    legalMoves = [];

    turn = turn === COLORS.WHITE
        ? COLORS.BLACK
        : COLORS.WHITE;

    renderBoard();

    updateStatus();

    updateCaptured();
}

function showPromotionModal(promos) {
    pendingPromotion = promos;

    const color =
        board[promos[0].from[0]][promos[0].from[1]].color;

    promotionPieces.innerHTML = '';

    for (const promo of promos) {
        const btn = document.createElement('button');

        btn.className = 'chess__modal-piece-btn';

        btn.textContent = UNICODE_PIECES[promo.promoType];

        btn.addEventListener('click', () => {
            modalOverlay.classList.remove(
                'chess__modal-overlay--active'
            );

            pendingPromotion = null;

            executeMove(promo);
        });

        promotionPieces.appendChild(btn);
    }

    modalOverlay.classList.add(
        'chess__modal-overlay--active'
    );
}

function newGame() {
    initBoard();

    turn = COLORS.WHITE;

    selectedCell = null;

    legalMoves = [];

    gameOver = false;

    history = [];

    lastMove = null;

    enPassantTarget = null;

    castling = {
        wK: true,
        wQ: true,
        bK: true,
        bQ: true
    };

    renderBoard();

    updateStatus();

    updateCaptured();
}

function undoMove() {
    if (history.length === 0 || gameOver) return;

    const state = history.pop();

    board = state.board;

    turn = state.turn;

    castling = state.castling;

    enPassantTarget = state.enPassantTarget;

    lastMove = state.lastMove;

    selectedCell = null;

    legalMoves = [];

    renderBoard();

    updateStatus();

    updateCaptured();
}

document.getElementById('btn-new')
    .addEventListener('click', newGame);

document.getElementById('btn-undo')
    .addEventListener('click', undoMove);

newGame();