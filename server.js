const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// index.html 제공
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// 게임 방 관리 (간단한 매칭 로직)
let waitingPlayer = null;
const games = {};

io.on('connection', (socket) => {
    // 익명 닉네임 생성
    const anonymousName = `익명_${Math.floor(1000 + Math.random() * 9000)}`;
    socket.username = anonymousName;

    console.log(`${socket.username} 접속됨 (${socket.id})`);

    // 플레이어 대기열 및 방 참가 로직
    if (waitingPlayer === null) {
        waitingPlayer = socket;
        socket.emit('waiting', { message: '상대방을 기다리는 중입니다...', username: socket.username });
    } else {
        const gameId = `game_${Date.now()}`;
        const player1 = waitingPlayer;
        const player2 = socket;
        waitingPlayer = null;

        player1.join(gameId);
        player2.join(gameId);

        player1.gameId = gameId;
        player2.gameId = gameId;

        games[gameId] = {
            white: player1.id,
            black: player2.id,
            fen: 'start' // 체스 기물 시작 위치
        };

        // 각 플레이어에게 색상 지정 및 게임 시작 알림
        player1.emit('gameStart', { color: 'white', gameId, opponent: player2.username, username: player1.username });
        player2.emit('gameStart', { color: 'black', gameId, opponent: player1.username, username: player2.username });

        io.to(gameId).emit('chatMessage', {
            user: '시스템',
            text: '게임이 시작되었습니다! 즐거운 시간 되세요.'
        });
    }

    // 체스 말 이동 이벤트
    socket.on('move', (moveData) => {
        const gameId = socket.gameId;
        if (gameId && games[gameId]) {
            // 상대방에게 이동 전달
            socket.to(gameId).emit('move', moveData);
        }
    });

    // 채팅 메시지 이벤트
    socket.on('chatMessage', (msg) => {
        const gameId = socket.gameId;
        if (gameId) {
            io.to(gameId).emit('chatMessage', {
                user: socket.username,
                text: msg
            });
        }
    });

    // 연결 해제 처리
    socket.on('disconnect', () => {
        if (waitingPlayer === socket) {
            waitingPlayer = null;
        }
        if (socket.gameId) {
            io.to(socket.gameId).emit('chatMessage', {
                user: '시스템',
                text: `${socket.username}님이 연결을 종료했습니다.`
            });
            delete games[socket.gameId];
        }
    });
});

// Render 등 클라우드 환경의 PORT 변수 사용
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`서버가 포트 ${PORT}에서 실행 중입니다.`);
});
