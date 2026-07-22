const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

let waitingPlayer = null;
const games = {};

io.on('connection', (socket) => {
    // 클라이언트가 입력한 닉네임 적용 (없으면 기본 익명)
    const customUser = socket.handshake.query.customUsername;
    socket.username = customUser || `익명_${Math.floor(1000 + Math.random() * 9000)}`;

    console.log(`${socket.username} 접속됨`);

    if (waitingPlayer === null) {
        waitingPlayer = socket;
        socket.emit('waiting', { username: socket.username });
    } else {
        const gameId = `game_${Date.now()}`;
        const player1 = waitingPlayer;
        const player2 = socket;
        waitingPlayer = null;

        player1.join(gameId);
        player2.join(gameId);

        player1.gameId = gameId;
        player2.gameId = gameId;

        games[gameId] = { white: player1.id, black: player2.id };

        player1.emit('gameStart', { color: 'white', gameId, opponent: player2.username, username: player1.username });
        player2.emit('gameStart', { color: 'black', gameId, opponent: player1.username, username: player2.username });

        io.to(gameId).emit('chatMessage', { user: '시스템', text: '게임이 시작되었습니다!' });
    }

    socket.on('move', (moveData) => {
        if (socket.gameId && games[socket.gameId]) {
            socket.to(socket.gameId).emit('move', moveData);
        }
    });

    socket.on('chatMessage', (msg) => {
        if (socket.gameId) {
            io.to(socket.gameId).emit('chatMessage', { user: socket.username, text: msg });
        }
    });

    socket.on('disconnect', () => {
        if (waitingPlayer === socket) waitingPlayer = null;
        if (socket.gameId) {
            io.to(socket.gameId).emit('chatMessage', { user: '시스템', text: `${socket.username}님이 퇴장하셨습니다.` });
            delete games[socket.gameId];
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));